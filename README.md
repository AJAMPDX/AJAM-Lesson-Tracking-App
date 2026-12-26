# AJAM Lesson Tracking

Mobile-first Next.js studio for teachers and students. Run npm ci and npm run dev with NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in .env.local. Use npm run build for production. Never add secrets or student information to this repository.

Apply the studio migration to a fresh Supabase project once. An administrator provisions accounts through Supabase Auth and inserts the verified instructor UUID into public.teachers. For student access, associate the verified student UUID with the matching public.students.user_id. Confirm identity before linking. Teacher and student roles in demo mode affect only sample data in browser memory.

The microphone screen tests local capture and download only. No background recording, durable audio uploads or automatic transcription yet.
