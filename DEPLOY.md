# Deploying BI Platform to the company app server

Two-server AWS setup:
- **DB server** (already done ✅): private `172.31.24.84` / public `13.49.119.48`, db `bi_platform`, user `postgres`
- **App server** (Ubuntu, shared with other apps): `16.170.99.233`, user `ubuntu`, via MobaXterm SSH

Convention on this box: each app gets **its own port**; Nginx serves static files from
`/var/www/<app>` and proxies `/api/` to a local backend. We use:
- Public port **8070** (Nginx) → serves the site + proxies `/api/` → backend
- Backend on **localhost:4000**
- Project folder `~/bi-platform`, static files `/var/www/bi-platform`

Build artifacts are produced on the laptop and uploaded (server has no Java/Maven):
- `backend/target/bi-platform-backend-0.1.0.jar`
- `frontend/dist/`  (built with `VITE_API_URL=/api`)

---

## Step 1 — (server) install Java 17 + make the project folder
```bash
sudo apt update
sudo apt install -y openjdk-17-jre-headless
mkdir -p ~/bi-platform
```

## Step 2 — (upload via MobaXterm SFTP, left panel)
In MobaXterm's left file panel, go into `/home/ubuntu/bi-platform/`, then drag from Windows:
1. `backend\target\bi-platform-backend-0.1.0.jar`  → into `~/bi-platform/`
2. the whole `frontend\dist` folder              → into `~/bi-platform/`  (becomes `~/bi-platform/dist`)

## Step 3 — (server) run the backend as a service (port 4000 → DB via private IP)
```bash
sudo tee /etc/systemd/system/bi-backend.service > /dev/null <<'EOF'
[Unit]
Description=BI Platform Backend
After=network.target

[Service]
User=ubuntu
WorkingDirectory=/home/ubuntu/bi-platform
Environment=PORT=4000
Environment=PGHOST=172.31.24.84
Environment=PGPORT=5432
Environment=PGDATABASE=bi_platform
Environment=PGUSER=postgres
Environment=PGPASSWORD=P@ssw0rd
Environment=EXPLORER_ALLOWED_DBS=bi_platform
Environment=CORS_ALLOWED_ORIGINS=http://16.170.99.233:8070
ExecStart=/usr/bin/java -jar /home/ubuntu/bi-platform/bi-platform-backend-0.1.0.jar
Restart=always

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl daemon-reload
sudo systemctl enable --now bi-backend
sleep 8
curl http://localhost:4000/api/health      # expect {"status":"ok"}
```

## Step 4 — (server) publish the frontend files
```bash
sudo mkdir -p /var/www/bi-platform
sudo cp -r ~/bi-platform/dist/* /var/www/bi-platform/
```

## Step 5 — (server) add the Nginx site on port 8070 (does NOT touch other apps)
```bash
sudo tee /etc/nginx/sites-available/bi-platform > /dev/null <<'EOF'
server {
    listen 8070;
    listen [::]:8070;
    server_name 16.170.99.233;

    root /var/www/bi-platform;
    index index.html;

    location /api/ {
        proxy_pass http://127.0.0.1:4000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }

    location / {
        try_files $uri $uri/ /index.html;
    }

    location /assets/ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }
}
EOF

sudo ln -sf /etc/nginx/sites-available/bi-platform /etc/nginx/sites-enabled/bi-platform
sudo nginx -t && sudo systemctl reload nginx
```
> Note: we only **add** a symlink. We do NOT remove `default` or any other site.

## Step 6 — (server) open the port, then test
```bash
sudo ufw allow 8070/tcp 2>/dev/null; sudo ufw status | head -1
```
Also open **port 8070** in the **AWS Security Group** for this server (like 8001/8002 already are).
If you can't reach the AWS console, ask your supervisor to open inbound TCP 8070.

### Visit:  http://16.170.99.233:8070

---

## Redeploy later (after code changes)
Rebuild on the laptop, re-upload, then on the server:
```bash
# backend changed:
sudo systemctl restart bi-backend
# frontend changed:
sudo cp -r ~/bi-platform/dist/* /var/www/bi-platform/
```

## Manage
| Action | Command |
|---|---|
| Backend status | `sudo systemctl status bi-backend` |
| Backend logs | `sudo journalctl -u bi-backend -f` |
| Restart backend | `sudo systemctl restart bi-backend` |
| Reload Nginx | `sudo systemctl reload nginx` |
