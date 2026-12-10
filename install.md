# Install

```bash
kubectl create secret generic n8n-core-secrets --namespace ndb-automation --from-literal=N8N_ENCRYPTION_KEY="$(openssl rand -base64 32)" --from-literal=N8N_RUNNERS_AUTH_TOKEN="$(openssl rand -base64 32)"

helm install n8n oci://ghcr.io/n8n-io/n8n-helm-chart/n8n --namespace ndb-automation --values dev_values.yaml --version 2.1.0

helm install n8n oci://ghcr.io/n8n-io/n8n-helm-chart/n8n --namespace ndb-automation -f dev_values.yaml --version '^2.0.0'

helm install n8n oci://ghcr.io/n8n-io/n8n-helm-chart/n8n --namespace ndb-automation -f dev_values.yaml --version '^2.0.0'

helm uninstall n8n  --namespace ndb-automation

kubectl rollout status deployment --namespace  ndb-automation --selector app.kubernetes.io/instance=n8n

kubectl delete pod <PODNAME> --grace-period=0 --force --namespace ndb-automation
```
