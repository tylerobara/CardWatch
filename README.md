# CardWatch

Family gift card tracker (PWA). Cards belong to a person; log purchases; balances are computed.

## Dev
```
npm install
FAMILY_PASSCODE=dev npm run dev:server   # :3000 (needs Node >= 22.13)
npm run dev:web                          # :5173, proxies /api
npm test
```

## Deploy
1. Build/push image (Gitea workflow, or `docker build -t REGISTRY/cardwatch .`).
2. Create the secret (see `deploy/secret.example.yaml`).
3. Edit image/host in `deploy/cardwatch.yaml`, then `kubectl apply -f deploy/cardwatch.yaml`.
4. Open the HTTPS URL on each phone → Share/Menu → Add to Home Screen.

Data (SQLite + photos) lives on the PVC at `/data`; back it up.
