-- Gone Shipping: the rename from Pinout. Text only; no schema changes.
-- Old chat messages are left as they were written.

update public.rooms
   set description = 'News from the Gone Shipping crew. Read-only; stamps welcome.'
 where slug = 'announcements'
   and description = 'News from the Pinout crew. Read-only; stamps welcome.';

update public.sponsors
   set url = replace(url, 'utm_source=pinout&', 'utm_source=goneshipping&')
 where url like '%utm_source=pinout&%';
