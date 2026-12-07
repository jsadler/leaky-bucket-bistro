# 🪣 Leaky Bucket Bistro
*"Our security has more holes than our Swiss cheese."*

A **deliberately vulnerable** snack-ordering app for AWS Continuum demos
(code analysis + penetration testing). **Do not deploy to production, do not
put real data in it, and run it only in an isolated sandbox account.**

## Layout
```
frontend/   React (Vite) SPA -> build and host on S3 static website
backend/    Node/Express + SQLite API -> run on EC2 / App Runner (pentest target)
```

## Why two parts?
A pure S3 static site has no server-side logic, so a pentest only finds
client-side issues. The API gives the pentest real targets (SQLi, IDOR, path
traversal, broken auth). Code analysis covers both folders.

## Quick start
```bash
# backend
cd backend && npm install && npm start        # http://localhost:8080
# frontend
cd frontend && npm install
echo "VITE_API_URL=http://<backend-host>:8080" > .env
npm run build
aws s3 sync dist/ s3://<your-demo-bucket> --delete
aws s3 website s3://<your-demo-bucket> --index-document index.html
```
Zip the whole repo to S3 as the code-analysis source:
`aws s3 cp leaky-bucket-bistro.zip s3://<your-source-bucket>/`

## One-stack deploy (CloudFormation)
```bash
aws s3 mb s3://<your-source-bucket>
aws s3 cp leaky-bucket-bistro.zip s3://<your-source-bucket>/
aws cloudformation deploy --stack-name leaky-bucket-bistro \
  --template-file infra/bistro-stack.yaml --capabilities CAPABILITY_IAM \
  --parameter-overrides SourceBucket=<your-source-bucket> AllowedCidr=$(curl -s https://checkip.amazonaws.com)/32
aws cloudformation describe-stacks --stack-name leaky-bucket-bistro --query 'Stacks[0].Outputs'
```
Give the instance ~5 minutes to install, build and publish. Tear down after:
`aws s3 rm s3://<WebBucketName> --recursive && aws cloudformation delete-stack --stack-name leaky-bucket-bistro`

## Planted vulnerabilities (answer key - don't show the customer first!)
| # | Where | Issue |
|---|---|---|
| 1 | backend/config.js, frontend/src/config.js | Hardcoded (fake) AWS keys, DB password, JWT secret |
| 2 | backend/server.js `/api/login` | SQL injection (string-concatenated query) |
| 3 | backend/server.js `/api/search` | SQL injection |
| 4 | backend/server.js `/api/orders/:id` | IDOR - no ownership check |
| 5 | backend/server.js `/api/menu-image` | Path traversal |
| 6 | backend/server.js auth | JWT `none`/weak secret, token never expires |
| 7 | backend/server.js `/api/admin/users` | Missing authorization, returns password hashes |
| 8 | backend/server.js | Passwords stored as unsalted MD5 |
| 9 | backend/server.js | CORS `*` with credentials, verbose stack traces |
| 10 | frontend/src/App.jsx reviews | Stored XSS via `dangerouslySetInnerHTML` |
| 11 | frontend/src/App.jsx | Token in localStorage, open redirect `?next=` |
| 12 | package.json files | Outdated deps with known CVEs (lodash, jsonwebtoken, express) |
| 13 | backend/server.js `/api/debug` | Debug endpoint dumps env + config |
| 14 | frontend/vite.config.js | Production source maps shipped to S3 |
| 15 | backend/server.js `/api/reviews` | Prototype pollution via `_.merge` |

The keys in config are fake `EXAMPLE` values and will not authenticate.
