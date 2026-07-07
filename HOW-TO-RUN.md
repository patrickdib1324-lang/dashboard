# How to Run the BI Platform — My Notes

Quick guide for starting/stopping the app and fixing common problems.
The app has **two servers** that run separately:

| Server | Folder | Port | Start command | URL |
|--------|--------|------|---------------|-----|
| **Frontend** (the website) | `frontend` | 5173 | `npm run dev` | http://localhost:5173 |
| **Backend** (the API + data) | `backend` | 4000 | `.\run.ps1` | http://localhost:4000 |

> For the charts/Dashboard to show data, **both** servers must be running, each in its **own** window.

---

## PowerShell vs cmd (Command Prompt)

Both are text windows for typing commands, but:

- **cmd** = the old one. Prompt looks like `C:\Users\cis>` (no `PS`). **Cannot run `.ps1` scripts.**
- **PowerShell** = the modern one. Prompt looks like `PS C:\Users\cis>` (has `PS`). **Runs everything.**

**Rule: always use PowerShell.** It does everything cmd does, plus more.
If the prompt doesn't start with `PS`, type `powershell` and press Enter first.

To open it: press **Windows key** → type `powershell` → click **Windows PowerShell**.

> ⚠️ Don't paste the prompt part. Only type what comes *after* the `>`.
> The terminal prints `PS C:\...>` for you automatically.

---

## FRONTEND (the website)

### ▶️ Turn ON
```powershell
cd "c:\Users\cis\OneDrive\Desktop\intern_inmobiles\bi-platform\frontend"
npm run dev
```
Then open **http://localhost:5173**. Leave the window open.

### ⏹️ Turn OFF
- **If the window is open:** click it, press **Ctrl + C**.
- **If the window is gone but it's still running:**
```powershell
Get-NetTCPConnection -LocalPort 5173 -State Listen | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }
```

---

## BACKEND (the API + data)

Needs PostgreSQL running. **Must use PowerShell** (it's a `.ps1` script).

### ▶️ Turn ON
```powershell
cd "c:\Users\cis\OneDrive\Desktop\intern_inmobiles\bi-platform\backend"
.\run.ps1
```
Type the Postgres password when asked. Wait for this line = success:
```
Started BiPlatformApplication in X seconds
```
Then it's live at **http://localhost:4000**. Leave the window open.

### ⏹️ Turn OFF
- **If the window is open:** click it, press **Ctrl + C**.
- **If the window is gone but it's still running:**
```powershell
Get-NetTCPConnection -LocalPort 4000 -State Listen | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }
```

---

## Check if a server is running
```powershell
(Test-NetConnection localhost -Port 5173 -WarningAction SilentlyContinue).TcpTestSucceeded   # frontend
(Test-NetConnection localhost -Port 4000 -WarningAction SilentlyContinue).TcpTestSucceeded   # backend
```
`True` = running, `False` = off.

---

## Troubleshooting (common problems)

| Problem | Why | Fix |
|---------|-----|-----|
| `running scripts is disabled on this system` | PowerShell blocks scripts by default | Run once: `Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned` (answer `Y`) |
| `.\run.ps1` does nothing, returns instantly | You're in **cmd**, not PowerShell | Type `powershell` first, then run it |
| `Port 4000 was already in use` | A backend is already running | Stop the old one (Turn OFF backend above), then start again |
| `Port 5173 is in use` | A frontend is already running | Vite auto-uses 5174, or stop the old one |
| `'npm' is not recognized` | Node not on PATH | Install Node from nodejs.org, reopen terminal |
| `Cannot find module` / `vite: not found` | Dependencies missing | In `frontend`: run `npm install` |
| Site loads but charts empty / "is the backend running on :4000?" | Backend not started | Start the backend |
| `The term 'C:\...>cd' is not recognized` | You pasted the prompt text too | Only type the command, not the `PS C:\...>` part |

### Quick mental checklist when something breaks
1. Is the **frontend** running (`npm run dev`)? If not, start it.
2. Do I need data? Is the **backend** running (`.\run.ps1`)? If not, start it.
3. Still broken? Run `npm install` in `frontend`, then `npm run dev` again.

> 90% of the time the answer is simply: **a server isn't running — start it.**

---

## The normal daily routine
1. **PowerShell window 1** → start backend (`cd backend`, `.\run.ps1`, type password)
2. **PowerShell window 2** → start frontend (`cd frontend`, `npm run dev`)
3. Open **http://localhost:5173**
4. When done: **Ctrl + C** in each window.
