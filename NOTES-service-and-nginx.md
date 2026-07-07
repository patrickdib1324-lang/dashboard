# Notes — systemd (.service) & Nginx: what keeps the site running on the server

Simple notes on the two things that keep the deployed website running 24/7,
and the difference between "local (laptop)" and "server".

---

## Local (laptop) vs Server

| | Local (my laptop) | Server (deployed) |
|---|---|---|
| Backend | `.\run.ps1` in a terminal | a **systemd service** (background) |
| Frontend | `npm run dev` in a terminal | **Nginx** serves the built files |
| Stays on? | ❌ stops when I close the window / turn off the PC | ✅ runs 24/7 automatically |
| Needs me? | ✅ I must keep terminals open | ❌ nobody needed |

The server is a computer (AWS) that never turns off, and it runs the app as
**background services** — so the website is always reachable.

---

## Each thing = a FILE + a PROGRAM

```
   A FILE (instructions)      →  read by  →   A PROGRAM (does the work)

bi-backend.service            →              systemd  → keeps the backend running
bi-platform (nginx config)    →              Nginx    → serves the frontend
```

- **The file** = a recipe card (written instructions I created).
- **The program** = the chef (already installed, always running) that follows the recipe.

---

## 1) systemd — keeps the BACKEND running

- **Program:** `systemd` (built into Linux, always running, manages services).
- **File I created:** `/etc/systemd/system/bi-backend.service`

What it does: starts the backend jar, keeps it running in the background,
**auto-restarts** if it crashes, and **auto-starts on boot**.

### The file contents
```ini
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
ExecStart=/usr/bin/java -jar /home/ubuntu/bi-platform/bi-platform-backend-0.1.0.jar
Restart=always

[Install]
WantedBy=multi-user.target
```

Line meanings:
- `ExecStart` = the command to run (the jar)
- `Environment=` lines = the database settings passed to the app
- `Restart=always` = if it stops/crashes, start it again
- `WantedBy=multi-user.target` = start it on boot (once enabled)

### Managing it (run on the server)
```bash
sudo systemctl status bi-backend      # is it running?
sudo systemctl restart bi-backend     # restart (after uploading a new jar)
sudo systemctl enable bi-backend      # auto-start on boot (already done)
sudo journalctl -u bi-backend -f      # live logs
```

---

## 2) Nginx — serves the FRONTEND (and is the public front door)

- **Program:** `nginx` (a web server, installed on the box, always running).
- **File I created:** `/etc/nginx/sites-available/bi-platform`
  (linked into `/etc/nginx/sites-enabled/` to turn it on)

What it does: on port 8070 it serves the built frontend files, and forwards
`/api/` requests to the backend (which is hidden on localhost:4000).

### The file contents
```nginx
server {
    listen 8070;
    listen [::]:8070;
    server_name 16.170.99.233;

    root /var/www/bi-platform;      # the built frontend files
    index index.html;

    location /api/ {
        proxy_pass http://127.0.0.1:4000;   # forward API calls to the backend
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header Origin "";          # avoids the CORS block
    }

    location / { try_files $uri $uri/ /index.html; }   # SPA fallback
    location /assets/ { expires 1y; add_header Cache-Control "public, immutable"; }
}
```

Line meanings:
- `listen 8070` = the public port (site is at http://16.170.99.233:8070)
- `root` = folder of the built frontend files it serves
- `location /api/ ... proxy_pass` = send API calls to the backend on port 4000
- `location /` = for any other path, serve index.html (React handles routing)

### Managing it (run on the server)
```bash
sudo nginx -t                    # test the config is valid
sudo systemctl reload nginx      # apply config changes
sudo systemctl status nginx      # is it running?
```

---

## Important: backend is HIDDEN, only Nginx is public

```
Internet ──► Nginx (port 8070, PUBLIC) ──► Backend (port 4000, localhost only) ──► PostgreSQL
```
- Only **Nginx** faces the internet.
- The **backend** listens on localhost only — the outside can't reach it directly.
- systemd just keeps the backend alive *inside*; it does NOT expose it.
- Reaching the backend from outside only works **through** Nginx's `/api/` rule.

Why hide it: the backend holds the database password, so it stays locked inside.

---

## One-line summary
- **systemd** (program) reads **bi-backend.service** (file) → keeps the **backend** running 24/7.
- **Nginx** (program) reads **bi-platform** (config file) → serves the **frontend** + is the public door.
- Both run as background services on an always-on server → the site is automatically always up.
