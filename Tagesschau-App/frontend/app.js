const { createClient } = supabase;
const SUPABASE_URL = "https://uxpjdetvcvyinmpwvqhx.supabase.co";
const SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InV4cGpkZXR2Y3Z5aW5tcHd2cWh4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzM5MTg2NzIsImV4cCI6MjA4OTQ5NDY3Mn0.O-hd2-Gn9x9lrx1E7xbDHijJFAE28woIqt87_zNGyTk";

const db = createClient(SUPABASE_URL, SUPABASE_KEY);

const videoGrid = document.getElementById('videoGrid');
const loader = document.getElementById('loader');

// Fetch and render videos
async function fetchVideos() {
  console.log('Fetching videos from Supabase...');
  try {
    const { data: videos, error } = await db
      .from('tagesschau_videos')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
        console.error('Supabase Query Error:', error);
        throw error;
    }

    console.log('Videos retrieved:', videos.length);
    loader.style.display = 'none';

    if (!videos || videos.length === 0) {
      videoGrid.innerHTML = '<p style="color:#94a3b8; text-align:center; grid-column: 1/-1;">Noch keine Videos analysiert oder Tabelle leer. Das Backend-Skript läuft gerade im Terminal.</p>';
      return;
    }

    videoGrid.innerHTML = ''; // Clear previous content
    videos.forEach(video => {
      console.log('Rendering video:', video.title);
      const card = document.createElement('div');
      card.className = 'video-card';
      
      card.innerHTML = `
        <video class="video-player" controls preload="metadata" poster="${video.poster_url || ''}">
            <source src="${video.video_url}" type="video/mp4">
            Dein Browser unterst&uuml;tzt das Video-Tag nicht.
        </video>
        <div class="video-content">
          <h3 class="video-title">${video.title}</h3>
          
          <div class="video-section">
            <h4>KI-Zusammenfassung</h4>
            <p class="summary-text">${video.summary || 'Keine Zusammenfassung verf&uuml;gbar.'}</p>
          </div>
          
          <div class="video-section">
            <h4>Visuelle Beschreibung</h4>
            <p>${video.description || 'Keine Beschreibung.'}</p>
          </div>

          <div class="video-section">
            <h4>Transkription</h4>
            <div class="transcription-box">
              ${video.transcription || 'Kein Transkript.'}
            </div>
          </div>
        </div>
      `;
      
      videoGrid.appendChild(card);
    });

  } catch (err) {
    console.error('Frontend Error:', err);
    loader.style.display = 'block';
    loader.style.backgroundColor = 'rgba(239, 68, 68, 0.1)';
    loader.innerHTML = `
        <div style="color: #ef4444; padding: 20px; border: 1px solid #ef4444; border-radius: 8px;">
            <strong>Fehler beim Laden der Videos:</strong><br>
            ${err.message || 'Netzwerkfehler oder falsche Keys.'}<br><br>
            <small>Tipp: Prüfen Sie die Browser-Konsole (F12 -> Console) auf Details.</small>
        </div>
    `;
  }
}

// Setup Newsletter
document.getElementById('subscribeBtn').addEventListener('click', async () => {
    const emailInput = document.getElementById('emailInput');
    const msg = document.getElementById('subscribeStatus');
    const email = emailInput.value.trim();
    
    if (!email || !email.includes('@')) {
        msg.textContent = 'Bitte gültige E-Mail eingeben.';
        msg.className = 'status-msg';
        msg.style.color = '#ef4444';
        return;
    }
    
    msg.textContent = 'Trage ein...';
    msg.style.color = '#94a3b8';
    
    const { error } = await db.from('subscribers').insert({ email });
    
    if (error) {
        // If unique constraint fails
        if (error.code === '23505') {
             msg.textContent = 'Sie sind bereits angemeldet!';
             msg.style.color = '#10b981';
        } else {
             msg.textContent = 'Fehler: ' + error.message;
             msg.style.color = '#ef4444';
        }
    } else {
        msg.textContent = 'Erfolgreich zum Newsletter angemeldet!';
        msg.style.color = '#10b981';
        emailInput.value = '';
    }
});

// Run
fetchVideos();
