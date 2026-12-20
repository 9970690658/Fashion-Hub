# Fashion Hub (new project)

## Kaise chalana hai
1. Is folder ko VS Code me kholo.
2. `index.html` pe right click -> **Open with Live Server** (Live Server extension). Ya seedha `index.html` double-click bhi chalega.

## Pages
| File | Kaun use karega |
|---|---|
| `index.html` | Employee: Login, Register, Forgot password |
| `employee.html` | Employee dashboard (login ke baad khulta hai) |
| `admin.html` | Sirf aap (admin). Iska link kisi ko mat do. |

Admin email: `amijsutar456@gmail.com`. Password code me likha nahi hai, sirf uska hash hai.

## Folder
```
css/style.css     poora design
js/store.js       DATA LAYER (abhi browser me save hota hai). Supabase isi file me lagega.
js/ui.js          shared cheezein (popup, table, sidebar)
js/auth.js        employee login / register / forgot
js/employee.js    employee dashboard
js/admin.js       admin panel
```

## Aapka kaam ka flow
1. Employee `index.html` pe register karta hai -> status "Waiting approval". Login nahi ho sakta.
2. Admin: **Approvals** me Approve. Tab hi employee ka dashboard khulta hai.
3. Admin: **Give data** me Google Maps / Excel se copy kiya data paste -> employee chuno -> "Give leads". Duplicate numbers apne aap skip.
4. Employee: **My leads** me Call dabata hai, result mark karta hai (No answer / Follow-up / Interested / Not interested).
5. Customer ne paise diye: Admin dashboard ke **Deals to confirm** me "Confirm deal" -> amount daalo -> 20% commission employee ko dikhta hai, lead employee ki list se hat jaati hai.
6. Attendance: employee ka login = check-in, Logout = check-out. Admin: **Attendance** me date wise time, late, absent, kitna kaam kiya.
7. Forgot password: employee request bhejta hai -> Admin **Approvals** me "Set new password" -> naya password employee ko batao.

## Zaruri baat (demo mode)
Abhi data sirf us browser me save hota hai. Isliye admin ka daala data employee ke dusre phone/computer pe nahi dikhega.
Sab dikhne ke liye agla step: **Supabase** (database + login). Hosting ke liye Render ya Netlify (static site).
Tab `js/store.js` ke functions Supabase se jodenge, baaki files same rahengi.
