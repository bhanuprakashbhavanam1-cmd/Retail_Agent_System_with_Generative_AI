import os
import tempfile
import unittest
from unittest.mock import MagicMock, patch

TEMP_DIR = tempfile.TemporaryDirectory()
os.environ["RETAIL_DB_PATH"] = os.path.join(TEMP_DIR.name, "test.sqlite3")
os.environ["GEMINI_API_KEY"] = ""

from fastapi.testclient import TestClient

from app.database import get_table_counts, initialize_database
from app.main import app


class RetailSupportApiTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        initialize_database()
        cls.client_context = TestClient(app)
        cls.client = cls.client_context.__enter__()
        response = cls.client.post(
            "/auth/login",
            json={"email": "demo@retail.test", "password": "Demo123!"},
        )
        cls.token = response.json()["access_token"]
        cls.headers = {"Authorization": f"Bearer {cls.token}"}

    @classmethod
    def tearDownClass(cls):
        cls.client_context.__exit__(None, None, None)
        TEMP_DIR.cleanup()

    def test_seed_contains_one_thousand_rows_per_demo_table(self):
        self.assertEqual(
            get_table_counts(),
            {"customers": 1000, "products": 1000, "orders": 1000, "order_items": 1000},
        )

    def test_login_rejects_bad_credentials(self):
        response = self.client.post(
            "/auth/login",
            json={"email": "demo@retail.test", "password": "not-the-password"},
        )
        self.assertEqual(response.status_code, 401)

    def test_chat_requires_login(self):
        response = self.client.post("/chat", json={"message": "Where is my order?"})
        self.assertEqual(response.status_code, 401)

    def test_order_question_uses_customer_scoped_order(self):
        response = self.client.post(
            "/chat",
            headers=self.headers,
            json={"message": "Can you check my latest order?"},
        )
        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(payload["intent"], "order")
        self.assertIn("Order #1", payload["answer"])
        self.assertEqual(payload["llm_mode"], "local-demo")

    def test_return_question_uses_return_policy(self):
        response = self.client.post(
            "/chat",
            headers=self.headers,
            json={"message": "How do I return an item?"},
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["intent"], "returns")
        self.assertIn("30 days", response.json()["answer"])

    def test_stream_reports_specialist_and_response_progress(self):
        response = self.client.post(
            "/chat/stream",
            headers=self.headers,
            json={"message": "Where is my latest order?"},
        )
        self.assertEqual(response.status_code, 200)
        events = [line[6:] for line in response.text.splitlines() if line.startswith("data: ")]
        payloads = [__import__("json").loads(event) for event in events]
        agents = [item["agent"] for item in payloads if item["type"] == "progress"]
        self.assertEqual(
            agents,
            ["intent_agent", "order_agent", "response_agent"],
        )
        self.assertEqual(payloads[-1]["type"], "answer")

    def test_chat_history_is_scoped_to_signed_in_user(self):
        created = self.client.post(
            "/chat",
            headers=self.headers,
            json={"message": "What is your shipping policy?"},
        )
        self.assertEqual(created.status_code, 200)
        response = self.client.get("/chat/history", headers=self.headers)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.json()["messages"]), 1)

        admin_login = self.client.post(
            "/auth/login",
            json={"email": "admin@retail.test", "password": "Admin123!"},
        )
        admin_headers = {
            "Authorization": f"Bearer {admin_login.json()['access_token']}"
        }
        admin_history = self.client.get("/chat/history", headers=admin_headers)
        self.assertEqual(admin_history.json()["messages"], [])

    def test_gemini_response_agent_uses_configured_model(self):
        fake_response = MagicMock()
        fake_response.is_error = False
        fake_response.json.return_value = {
            "candidates": [
                {
                    "content": {
                        "parts": [{"text": "Your Order #1 is shipped."}]
                    }
                }
            ]
        }
        fake_client = MagicMock()
        fake_client.__enter__.return_value = fake_client
        fake_client.post.return_value = fake_response
        with patch.dict(
            os.environ,
            {"GEMINI_API_KEY": "AIzaTestKey", "GEMINI_MODEL": "gemini-flash-latest"},
        ), patch("app.agents.httpx.Client", return_value=fake_client):
            response = self.client.post(
                "/chat",
                headers=self.headers,
                json={"message": "Where is my latest order?"},
            )
        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(payload["answer"], "Your Order #1 is shipped.")
        self.assertEqual(payload["llm_mode"], "gemini:gemini-flash-latest")
        called_url = fake_client.post.call_args.args[0]
        self.assertIn("gemini-flash-latest:generateContent", called_url)

    def test_clear_chat_history_is_scoped_to_signed_in_user(self):
        self.client.post(
            "/chat",
            headers=self.headers,
            json={"message": "What is your shipping policy?"},
        )
        admin_login = self.client.post(
            "/auth/login",
            json={"email": "admin@retail.test", "password": "Admin123!"},
        )
        admin_headers = {
            "Authorization": f"Bearer {admin_login.json()['access_token']}"
        }
        self.client.post(
            "/chat",
            headers=admin_headers,
            json={"message": "What is your return policy?"},
        )

        cleared = self.client.delete("/chat/history", headers=self.headers)
        self.assertEqual(cleared.status_code, 200)
        self.assertGreaterEqual(cleared.json()["deleted"], 1)

        demo_history = self.client.get("/chat/history", headers=self.headers)
        self.assertEqual(demo_history.json()["messages"], [])

        admin_history = self.client.get("/chat/history", headers=admin_headers)
        self.assertEqual(len(admin_history.json()["messages"]), 1)

    def test_admin_endpoints_enforce_role_and_manage_store_data(self):
        forbidden = self.client.get("/admin/overview", headers=self.headers)
        self.assertEqual(forbidden.status_code, 403)

        admin_login = self.client.post(
            "/auth/login",
            json={"email": "admin@retail.test", "password": "Admin123!"},
        )
        admin_headers = {
            "Authorization": f"Bearer {admin_login.json()['access_token']}"
        }

        overview = self.client.get("/admin/overview", headers=admin_headers)
        self.assertEqual(overview.status_code, 200)
        self.assertEqual(overview.json()["counts"]["orders"], 1000)

        updated_order = self.client.patch(
            "/admin/orders/1",
            headers=admin_headers,
            json={"status": "delivered"},
        )
        self.assertEqual(updated_order.status_code, 200)
        self.assertEqual(updated_order.json()["status"], "delivered")

        updated_product = self.client.patch(
            "/admin/products/1",
            headers=admin_headers,
            json={"price": 49.99, "stock": 12},
        )
        self.assertEqual(updated_product.status_code, 200)
        self.assertEqual(updated_product.json()["price"], 49.99)
        self.assertEqual(updated_product.json()["stock"], 12)

        customers = self.client.get(
            "/admin/customers?search=Customer%200001", headers=admin_headers
        )
        self.assertEqual(customers.status_code, 200)
        self.assertEqual(customers.json()["customers"][0]["id"], 1)

        updated_policy = self.client.put(
            "/admin/policies/shipping",
            headers=admin_headers,
            json={"details": "Express shipping takes 1-2 business days."},
        )
        self.assertEqual(updated_policy.status_code, 200)
        self.assertIn("1-2 business days", updated_policy.json()["details"])


if __name__ == "__main__":
    unittest.main()
