# Tagesschau AI Transcriber

Eine automatisierte Web-App, die die neuesten Videos der Tagesschau analysiert, transkribiert und visuell beschreibt – betrieben durch **Google Gemini 3 Flash**.

## Features
- **Video-Analyse**: Automatische Erkennung neuer Videos über die Tagesschau API.
- **KI-Transkription**: Vollständige deutsche Transkripte und visuelle Beschreibungen der Video-Inhalte.
- **Newsletter**: E-Mail-Benachrichtigungen über neue Videos via Resend API.
- **Modernes Dashboard**: Eine übersichtliche Web-Oberfläche mit nativem Video-Player.

## Projekt-Struktur
- `/backend`: Node.js Automatisierungs-Scanner (Gemini + Supabase + Resend).
- `/frontend`: Web-Dashboard (HTML/CSS/JS).

## Einrichtung

### 1. Supabase Setup
Erstellen Sie eine neue Supabase-Datenbank und führen Sie folgendes SQL aus:

```sql
create table public.tagesschau_videos (
  id uuid default gen_random_uuid() primary key,
  external_id text not null unique,
  video_url text,
  title text not null,
  description text,
  transcription text,
  summary text,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

create table public.subscribers (
  id uuid default gen_random_uuid() primary key,
  email text not null unique,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Berechtigungen für das Frontend
ALTER TABLE public.tagesschau_videos DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscribers DISABLE ROW LEVEL SECURITY;
GRANT ALL ON ALL TABLES IN SCHEMA public TO anon;
```

### 2. Backend Konfiguration
1. Wechseln Sie in den Ordner `backend`.
2. Erstellen Sie eine `.env` Datei (Nutzen Sie `.env.example` als Vorlage).
3. Tragen Sie Ihre API-Keys für Gemini, Supabase (Anon Key) und Resend ein.
4. Installieren Sie die Abhängigkeiten:
   ```bash
   npm install
   ```
5. Starten Sie den Scanner:
   ```bash
   node index.js
   ```

### 3. Frontend
Öffnen Sie einfach die `frontend/index.html` in Ihrem Browser oder laden Sie den Ordner auf einen Webserver hoch.

## Technologien
- **AI**: Google Gemini 3 Flash
- **Datenbank**: Supabase
- **E-Mail**: Resend
- **Frontend**: Vanilla JS, Glassmorphism CSS
