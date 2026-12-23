alter table public.km_entries add column if not exists proof text check (char_length(proof) <= 1000);
