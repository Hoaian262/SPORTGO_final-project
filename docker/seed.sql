\getenv demo DEMO_PASSWORD
INSERT INTO auth.users (instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,
 raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,recovery_token,
 email_change_token_new,email_change)
SELECT '00000000-0000-0000-0000-000000000000',gen_random_uuid(),'authenticated','authenticated',
 r||'@sportgo.test',crypt(:'demo', gen_salt('bf',10)),now(),
 '{"provider":"email","providers":["email"]}',jsonb_build_object('full_name','Demo '||r),
 now(),now(),'','','',''
FROM unnest(ARRAY['admin','host01','host02','customer01','customer02']) r;

INSERT INTO auth.identities(provider_id,user_id,identity_data,provider,created_at,updated_at)
SELECT id::text,id,jsonb_build_object('sub',id::text,'email',email,'email_verified',true),'email',now(),now()
FROM auth.users WHERE email IN ('admin@sportgo.test','host01@sportgo.test','host02@sportgo.test','customer01@sportgo.test','customer02@sportgo.test');

UPDATE public.profiles p SET role=CASE
    WHEN u.email LIKE 'host%@sportgo.test' THEN 'host'::public.user_role
    WHEN u.email LIKE 'admin%@sportgo.test' THEN 'admin'::public.user_role
    ELSE 'customer'::public.user_role
END
FROM auth.users u WHERE p.id=u.id AND u.email IN ('admin@sportgo.test','host01@sportgo.test','host02@sportgo.test','customer01@sportgo.test','customer02@sportgo.test');

INSERT INTO public.sports(name,slug) VALUES ('Cầu lông','badminton') RETURNING id AS sport \gset
INSERT INTO public.venues(host_id,name,slug,address,status)
SELECT id,'SportGo Demo','sportgo-demo','123 Đường Demo','approved' FROM auth.users
WHERE email='host02@sportgo.test' RETURNING id AS venue \gset
INSERT INTO public.courts(venue_id,sport_id,name,base_price)
VALUES (:'venue',:sport,'Sân demo 01',150000) RETURNING id AS court \gset
INSERT INTO public.court_slots(court_id,start_at,end_at,price)
SELECT :'court',s,s+interval '1 hour',150000
FROM generate_series(date_trunc('day',now()),date_trunc('day',now())+interval '60 days',interval '1 hour') s
WHERE extract(hour FROM s AT TIME ZONE 'Asia/Ho_Chi_Minh') BETWEEN 7 AND 20;

INSERT INTO public.vouchers(code,name,created_by,discount_type,discount_value,usage_limit,per_user_limit,expires_at)
SELECT 'SPORTGO10','Ưu đãi demo',id,'percentage',10,100,1,now()+interval '1 year'
FROM auth.users WHERE email='admin@sportgo.test';
