# BlackSpot (Windows PowerShell)

## Run
Needs Node.js LTS. In this folder:

    npm install
    npm run dev

Open the address shown.

## Supabase (for reports)
1. Create a project at supabase.com.
2. SQL Editor: paste all of supabase.sql and Run.
3. Copy the Project URL and the publishable (or anon) key into .env.
   Never use the secret or service_role key.
4. Stop the server (Ctrl+C) and run `npm run dev` again.

## Test
- Three red circles appear.
- Simulate ride: marker moves (5x real time). Try 20 km/h, then 60 km/h for the stronger warning.
- Force night and rain mode: circles grow to 500 m.
- Report a spot: tap map, type, Save. Refresh; it is still there.
- Use my location: allow permission.
- SOS: test on a phone. It only opens the SMS app; you press Send.

## Deploy to Vercel
    npm run build
    npm install -g vercel
    vercel login
    vercel
    vercel env add VITE_SUPABASE_URL production
    vercel env add VITE_SUPABASE_KEY production
    vercel --prod

Open the https link on your phone (GPS needs https).

## Limits to tell judges
- Sample spots are made up.
- Keep the screen on and the page open; phones may pause background tracking.
- Anyone can add reports; there is no moderation yet.
