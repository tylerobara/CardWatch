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
1. Pushing to `main` runs the GitHub workflow, which tests and publishes `ghcr.io/tylerobara/cardwatch` (latest + sha). Make the package public in GitHub (Packages → settings) so the cluster can pull it without a secret.
2. Create the secret (see `deploy/secret.example.yaml`).
3. Apply `deploy/cardwatch.yaml` (host `cards.obara.dev`), or deploy via the k8slab ArgoCD app.
4. Open the HTTPS URL on each phone → Share/Menu → Add to Home Screen.

Data (SQLite + photos) lives on the PVC at `/data`; back it up.
