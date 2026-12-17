import sqlite3
import os
import requests
import json
import time
import cloudinary
import cloudinary.uploader
import cloudinary.api as cloudinary_api

# This test script verifies the validity of a Cloudinary backup
def test_backup_validity():
    # 1. Setup Cloudinary (using the same credentials as app.py for test)
    cloudinary.config(
        cloud_name="diocrcpdl",
        api_key="633288168755168",
        api_secret="fWtJvHuIIVmRVDnz0PGoR7beeLc",
        secure=True
    )
    
    print("Testing manual backup creation...")
    # Use a test ID to avoid touching production backups
    TEST_BACKUP_ID = "pimut_pos/test/pos_db_validation.db"
    PROD_DB = "backend/pos.db"
    
    if not os.path.exists(PROD_DB):
        print(f"Error: {PROD_DB} not found locally.")
        return

    try:
        # 2. Upload to Cloudinary
        with open(PROD_DB, 'rb') as f:
            res = cloudinary.uploader.upload(
                f,
                public_id=TEST_BACKUP_ID,
                resource_type="raw",
                overwrite=True
            )
        print(f"Uploaded to Cloudinary: {res.get('secure_url')}")
        
        # 3. Download back to a temp file
        temp_db = "backend/pos_test_val.db"
        r = requests.get(res.get('secure_url'))
        with open(temp_db, 'wb') as f:
            f.write(r.content)
            
        # 4. Verify it's a valid SQLite database
        print("Verifying SQLite format...")
        conn = sqlite3.connect(temp_db)
        cursor = conn.cursor()
        cursor.execute("SELECT name FROM sqlite_master WHERE type='table';")
        tables = [row[0] for row in cursor.fetchall()]
        conn.close()
        
        print(f"Found tables: {tables}")
        if "products" in tables and "users" in tables:
            print("SUCCESS: Backup is a valid restorable SQLite database.")
        else:
            print("FAILURE: Backup is missing required tables.")
            
        # 5. Cleanup
        if os.path.exists(temp_db):
            os.remove(temp_db)
            
    except Exception as e:
        print(f"Test failed with error: {e}")

if __name__ == "__main__":
    test_backup_validity()
