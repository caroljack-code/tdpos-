import sqlite3
import os

db_path = os.path.join('backend', 'pos.db')
if not os.path.exists(db_path):
    print(f"Database not found at {db_path}")
else:
    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()
    
    print("Tables:")
    cursor.execute("SELECT name FROM sqlite_master WHERE type='table';")
    tables = cursor.fetchall()
    for table in tables:
        print(f"- {table['name']}")
        cursor.execute(f"PRAGMA table_info({table['name']});")
        cols = cursor.fetchall()
        for col in cols:
            print(f"  - {col['name']} ({col['type']})")
    
    conn.close()
