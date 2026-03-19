import { createClient } from '@supabase/supabase-js';
import { GoogleGenAI } from '@google/genai';
import { Resend } from 'resend';
import cron from 'node-cron';
import dotenv from 'dotenv';
import fs from 'fs';

dotenv.config();

// Configuration from Environment Variables
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY; 
const RESEND_API_KEY = process.env.RESEND_API_KEY;
const EMAIL_FROM = process.env.EMAIL_FROM || "onboarding@resend.dev";
const PLAYLIST_ID = process.env.PLAYLIST_ID || "PL4A2F331EE86DCC22";

// Initialize Clients
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);
const ai = new GoogleGenAI({ apiKey: GEMINI_API_KEY });
const resend = new Resend(RESEND_API_KEY);

async function checkAndProcessVideos() {
  console.log('Checking for new Tagesschau videos via Tagesschau API...');
  try {
    // 1. Fetch from Tagesschau API instead of YouTube
    // WICHTIG: Ersetzen Sie die URL falls nötig durch Ihren exakten Endpoint
    const apiUrl = `https://www.tagesschau.de/api2u/channels/`; 
    const response = await fetch(apiUrl, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    
    // Fallback falls der obere Endpoint blockiert: Sie können die JSON auch lokal ablegen und auslesen!
    if (!response.ok) throw new Error("Failed to fetch Tagesschau API: " + response.status);
    
    const data = await response.json();
    const videos = data.channels ? data.channels.filter(c => c.type === 'video') : [];
    
    for (const item of videos) {
      const videoId = item.externalId || item.sophoraId;
      const title = item.title;
      const mp4Url = item.streams?.h264xl || item.streams?.h264m || item.streams?.h264s;
      
      // Ignore videos without stream
      if (!title || !mp4Url) continue;
      
      // 2. Check if video exists in Supabase (we renamed youtube_id to external_id in the new SQL logic)
      const { data: existingData, error } = await supabase
        .from('tagesschau_videos')
        .select('id')
        .eq('external_id', videoId);
        
      if (error) {
        console.error("Supabase Error:", error.message);
        continue;
      }
      
      if (existingData.length === 0) {
        console.log(`New Tagesschau video found! [${videoId}] ${title}`);
        await processAndSaveVideo(item, videoId, title, mp4Url);
      }
    }
    console.log('Finished checking videos.');
  } catch (err) {
    console.error('Error in checkAndProcessVideos:', err.message);
  }
}

async function processAndSaveVideo(item, videoId, title, mp4Url) {
  try {
    console.log(`Downloading MP4 for Gemini Upload: ${mp4Url}`);
    
    // Download to temp file
    const res = await fetch(mp4Url);
    if (!res.ok) throw new Error("Failed to download mp4");
    const arrayBuffer = await res.arrayBuffer();
    const tmpPath = `/tmp/${videoId}.mp4`;
    fs.writeFileSync(tmpPath, Buffer.from(arrayBuffer));
    
    console.log('Uploading to Gemini API using File SDK...');
    const uploadFile = await ai.files.upload({
       file: tmpPath,
       config: { mimeType: 'video/mp4', displayName: title }
    });
    
    // Wait for PROCESSING to finish (Google processes video frames)
    let fileState = uploadFile.state;
    while (fileState === 'PROCESSING') {
        console.log('Waiting for Gemini to process the video API (can take a minute)...');
        await new Promise(r => setTimeout(r, 6000));
        const check = await ai.files.get({ name: uploadFile.name });
        fileState = check.state;
        if (fileState === 'FAILED') throw new Error("Gemini API failed to process the video");
    }

    const prompt = `
      Bitte transkribiere und beschreibe dieses Video der Tagesschau vollständig auf Deutsch.
      
      Wir benötigen das Ergebnis als striktes JSON Objekt mit folgenden Feldern:
      1. "description": Beschreibe detailliert was optisch im Video passiert.
      2. "transcription": Die vollständige deutsche Transkription (Text des Sprechers).
      3. "summary": Fasse die wichtigsten Kernpunkte in 3 Sätzen auf Deutsch zusammen.
    `;

    console.log('Generating content via Gemini...');
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: [
        {
          fileData: {
            fileUri: uploadFile.uri,
            mimeType: "video/mp4"
          }
        },
        { text: prompt }
      ],
      config: {
         responseMimeType: "application/json",
         responseSchema: {
             type: "OBJECT",
             properties: {
                 description: { type: "STRING" },
                 transcription: { type: "STRING" },
                 summary: { type: "STRING" }
             }
         }
      }
    });

    const result = JSON.parse(response.text);

    // Clean up local temp file
    fs.unlinkSync(tmpPath);

    // 4. Save to Supabase
    console.log('Saving to Supabase...');
    const { error: insertError } = await supabase.from('tagesschau_videos').insert({
      external_id: videoId,
      video_url: mp4Url,
      title: title,
      description: result.description,
      transcription: result.transcription,
      summary: result.summary,
      created_at: new Date().toISOString()
    });

    if (insertError) throw new Error(insertError.message);

    // 5. Send Email via Resend to all registered subscribers
    console.log('Fetching newsletter subscribers...');
    const { data: subscribers, error: subError } = await supabase.from('subscribers').select('email');
    
    if (subError) {
       console.error("Failed to fetch subscribers:", subError.message);
    } else if (subscribers && subscribers.length > 0) {
       console.log(`Sending Email notification to ${subscribers.length} subscribers...`);
       
       // Process emails in batches or iterate
       for (const sub of subscribers) {
           if (!sub.email) continue;
           
           await resend.emails.send({
             from: EMAIL_FROM,
             to: sub.email,
             subject: `Neues Tagesschau Video: ${title}`,
             html: `
               <h2>Neues Tagesschau-Video analysiert!</h2>
               <p><strong>Titel:</strong> ${title}</p>
               <p><strong>Video ansehen / Download:</strong> <a href="${mp4Url}">MP4 Link</a></p>
               <h3>Zusammenfassung</h3>
               <p>${result.summary}</p>
               <br/>
               <a href="#">Von Newsletter abmelden</a>
             `
           });
       }
       console.log('Finished sending emails.');
    } else {
       console.log('No subscribers found. Skipping email blast.');
    }

    console.log('Successfully processed:', title);

  } catch(e) {
    console.error(`Failed to process ${videoId}:`, e.message);
  }
}

// Run once and exit if started with --once flag OR if we are in a GitHub Action environment
if (process.argv.includes('--once') || process.env.GITHUB_ACTIONS) {
    checkAndProcessVideos().then(() => {
        console.log('Daily scan complete.');
        // We give it a moment to finish any log streams
        setTimeout(() => process.exit(0), 5000);
    });
} else {
    // Standard Mode: Run once on startup and then every hour
    checkAndProcessVideos();

    // Set up Cron to run every hour at minute 0
    cron.schedule('0 * * * *', () => {
        checkAndProcessVideos();
    });
    console.log('Scanner is running in persistent mode (Cron every hour).');
}
