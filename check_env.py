import os
print(f"VERCEL: {os.environ.get('VERCEL')}")
print(f"AWS_LAMBDA: {os.environ.get('AWS_LAMBDA_FUNCTION_NAME')}")
IS_SERVERLESS = bool(os.environ.get('VERCEL') or os.environ.get('AWS_LAMBDA_FUNCTION_NAME'))
print(f"IS_SERVERLESS: {IS_SERVERLESS}")
