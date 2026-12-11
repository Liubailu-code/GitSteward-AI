

import os
import sys
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_DIR = os.path.join(ROOT, ".data", "milvus_lite_data")
PORT = int(os.environ.get("MILVUS_LITE_PORT", "19530"))

os.makedirs(DATA_DIR, exist_ok=True)

os.environ["MILVUS_URI"] = f"http://127.0.0.1:{PORT}"

from milvus_lite.adapter.grpc.server import start_server_in_thread

server, db, port = start_server_in_thread(data_dir=DATA_DIR, host="127.0.0.1", port=PORT)
print(f"milvus-lite listening on http://127.0.0.1:{port} data_dir={DATA_DIR}", flush=True)
try:
    while True:
        time.sleep(3600)
except KeyboardInterrupt:
    server.stop(0)
    print("milvus-lite stopped", flush=True)
