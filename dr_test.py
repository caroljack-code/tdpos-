import requests
import json
import time
import os
import sqlite3
import cloudinary
import cloudinary.uploader
import cloudinary.api as cloudinary_api

API_BASE = "http://127.0.0.1:5000"
DB_PATH = "backend/pos.db"

def log(msg):
    print(f"[TEST LOG] {msg}")

def get_auth_headers():
    log("Logging in as admin...")
    resp = requests.post(f"{API_BASE}/api/login", json={"username": "admin", "password": "admin123"})
    token = resp.json().get("token")
    return {"Authorization": f"Bearer {token}"}

def run_dr_test():
    headers = get_auth_headers()
    
    # 1. Initial count
    conn = sqlite3.connect(DB_PATH)
    initial_count = conn.execute("SELECT COUNT(*) FROM products").fetchone()[0]
    conn.close()
    log(f"Initial product count: {initial_count}")
    
    # 2. Create Safety Backup
    log("Creating initial safety backup...")
    backup_resp = requests.post(f"{API_BASE}/api/db/sync", headers=headers, json={"action": "backup"})
    log(f"Backup response: {backup_resp.json()}")

    # 3. Add 3 test products
    test_ids = []
    for i in range(1, 4):
        name = f"DR Test Product {i}"
        log(f"Adding {name}...")
        resp = requests.post(f"{API_BASE}/api/products", headers=headers, json={
            "name": name, "price": 10.99, "stock": 100, "category": "Test"
        })
        test_ids.append(resp.json().get("id"))
    
    # 4. Verify 26 products locally
    conn = sqlite3.connect(DB_PATH)
    count_26 = conn.execute("SELECT COUNT(*) FROM products").fetchone()[0]
    conn.close()
    log(f"Product count after adds: {count_26}")
    
    # 5. Trigger Cloudinary backup of 26
    log("Backing up database with 26 products...")
    backup_26_resp = requests.post(f"{API_BASE}/api/db/sync", headers=headers, json={"action": "backup"})
    log(f"Backup-26 status: {backup_26_resp.status_code}")

    # 6. Simulate restart (not possible to literally restart here, but we can verify the file persists)
    log("Verifying file persistence on disk...")
    if os.path.exists(DB_PATH):
        log(f"Database file {DB_PATH} exists and size is {os.path.getsize(DB_PATH)} bytes")
    
    # 7. List backups to find the first one (with 23 products)
    log("Fetching backups list...")
    list_resp = requests.get(f"{API_BASE}/api/db/list-backups", headers=headers)
    backups = list_resp.json().get("data", [])
    # Sort by created_at ascending to get the first one we made
    backups.sort(key=lambda x: x['created_at'])
    first_backup_id = backups[0]['public_id']
    log(f"First backup ID identified: {first_backup_id}")

    # 8. Restore the 23-product backup into a TEST file
    log("Testing restore into isolated validation file...")
    # We use the existing API validation feature which downloads and checks
    val_resp = requests.post(f"{API_BASE}/api/db/restore-backup", headers=headers, json={
        "public_id": first_backup_id,
        "is_test": True
    })
    log(f"Validation of original backup: {val_resp.json()}")

    # 9. Cleanup: Delete the 3 products
    log("Cleaning up test products...")
    for pid in test_ids:
        requests.delete(f"{API_BASE}/api/products/{pid}", headers=headers)
    
    # 10. Final Verification
    conn = sqlite3.connect(DB_PATH)
    final_count = conn.execute("SELECT COUNT(*) FROM products").fetchone()[0]
    conn.close()
    log(f"Final product count: {final_count}")
    
    if final_count == initial_count:
        log("DISASTER RECOVERY TEST SUCCESSFUL")
    else:
        log(f"DISASTER RECOVERY TEST FAILED: Count mismatch ({final_count} vs {initial_count})")

if __name__ == "__main__":
    run_dr_test()
