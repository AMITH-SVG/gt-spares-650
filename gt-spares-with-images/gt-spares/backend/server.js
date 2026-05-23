'use strict';
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const rateLimit = require('express-rate-limit');
const helmet = require('helmet');

const app = express();
const PORT = process.env.PORT || 4000;
const JWT_SECRET = process.env.JWT_SECRET || 'gt_spares_secret_2025_CHANGE_ME';
const FRONTEND_URL = process.env.FRONTEND_URL || '*';

app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({
  origin: FRONTEND_URL === '*' ? true : [FRONTEND_URL, /localhost/],
  credentials: true,
  methods: ['GET','POST','PUT','PATCH','DELETE','OPTIONS'],
  allowedHeaders: ['Content-Type','Authorization']
}));
app.use(express.json({ limit: '10mb' }));

const limiter = rateLimit({ windowMs: 60000, max: 300 });
const authLimiter = rateLimit({ windowMs: 900000, max: 20, message: { error: 'Too many attempts' } });
app.use('/api/', limiter);
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);

// ─── DB ───────────────────────────────────────────────────────────────
const db = {
  users: [], orders: [], cart: {}, reviews: [],
  // ═══════════════════════════════════════════════════════════════════
  //  🖼️  PRODUCT DATA — Change "image" URLs to your own product photos
  //  The "image" URL is returned in the API response as p.image
  // ═══════════════════════════════════════════════════════════════════
  products: [
    {id:'p1', image:'https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=600&h=400&fit=crop&q=80', cat:'air-filter', brand:'K&N', name:'High-Flow Performance Air Filter', desc:'Direct bolt-on for GT 650. Up to 50% more airflow with washable & reusable cotton gauze media. Lifetime warranty. Dyno tested on 648cc parallel-twin.', price:3299, oldPrice:3999, emoji:'💨', badge:'hot', specs:['Washable','Cotton Gauze','OEM Fit','Lifetime Warranty'], stars:5, reviews:128, stock:15},
    {id:'p2', image:'https://images.unsplash.com/photo-1609205264571-39b72893dc7c?w=600&h=400&fit=crop&q=80', cat:'air-filter', brand:'BMC', name:'Race Series Air Filter', desc:'Italian engineered race-spec filter for the 648cc parallel-twin. Exceptional dust retention with maximum airflow for track and road.', price:4199, oldPrice:null, emoji:'💨', badge:'new', specs:['Race-Spec','Italian Made','Wet Oil','High Temp'], stars:5, reviews:43, stock:8},
    {id:'p3', image:'https://images.unsplash.com/photo-1504222490345-c075b626d0e4?w=600&h=400&fit=crop&q=80', cat:'air-filter', brand:'Pipercross', name:'Viper Foam Air Filter Kit', desc:'High-density multi-layer foam element with CNC-machined alloy frame. +18% airflow gain. Includes velocity stack adapter.', price:2799, oldPrice:3299, emoji:'💨', badge:'sale', specs:['Foam Element','Alloy Frame','+18% Airflow','Full Kit'], stars:4, reviews:67, stock:22},
    {id:'p4', image:'https://images.unsplash.com/photo-1568772585407-9361f9bf3a87?w=600&h=400&fit=crop&q=80', cat:'exhaust', brand:'SC Project', name:'CR-T Full Titanium Exhaust System', desc:'Hand-crafted in Vicenza, Italy. Grade-5 titanium header set with carbon fibre muffler. Deep, aggressive exhaust note for the GT 650.', price:42999, oldPrice:49999, emoji:'🔩', badge:'hot', specs:['Grade-5 Ti','Full System','Carbon End','Italy Made'], stars:5, reviews:89, stock:5},
    {id:'p5', image:'https://images.unsplash.com/photo-1449824913935-59a10b8d2000?w=600&h=400&fit=crop&q=80', cat:'exhaust', brand:'Zard', name:'Short Conical Slip-On Exhaust', desc:'Stainless steel slip-on with perforated inner sleeve. Euro 5 compliant. True bolt-on — no ECU remapping required. Saves 1.2kg.', price:18500, oldPrice:null, emoji:'🔩', badge:'new', specs:['SS 304','Slip-On','E5 Compliant','Bolt-On'], stars:4, reviews:52, stock:11},
    {id:'p6', image:'https://images.unsplash.com/photo-1519641471654-76ce0107ad1b?w=600&h=400&fit=crop&q=80', cat:'exhaust', brand:'Predator', name:'Twin Megaphone Exhaust — Café Style', desc:'Classic twin megaphone design for the Continental GT heritage. Chrome-polished SS304 with heat wrap. Pure café racer soundtrack.', price:12999, oldPrice:14999, emoji:'🔩', badge:null, specs:['Chrome SS','Twin Megaphone','Heat Wrap','Café Style'], stars:4, reviews:34, stock:18},
    {id:'p7', image:'https://images.unsplash.com/photo-1558618047-3c8c76ca7d13?w=600&h=400&fit=crop&q=80', cat:'headlight', brand:'Motodemic', name:'LED Evolution 7" Headlight', desc:'4,500 lumen LED with DRL halo ring. IP67 waterproof. Massive upgrade from stock halogen. True plug-and-play — no wiring changes.', price:8799, oldPrice:null, emoji:'💡', badge:'hot', specs:['4500 Lm','IP67','DRL Halo','Plug & Play'], stars:5, reviews:211, stock:30},
    {id:'p8', image:'https://images.unsplash.com/photo-1493146840517-a2fcd8e2f3e2?w=600&h=400&fit=crop&q=80', cat:'headlight', brand:'Custom Dynamics', name:'ProBEAM LED Headlight', desc:'TruBEAM optic technology with integrated position light. DOT/ECE road-legal. Perfect OEM-matching 7" diameter for the GT 650.', price:6499, oldPrice:7499, emoji:'💡', badge:null, specs:['DOT/ECE','TruBEAM','DRL Ring','7" Fit'], stars:4, reviews:95, stock:14},
    {id:'p9', image:'https://images.unsplash.com/photo-1590483736058-97cd82e1d09f?w=600&h=400&fit=crop&q=80', cat:'headlight', brand:'Kellermann', name:'Bullet 1000 LED Headlight', desc:'German precision micro-lens optics. Ultra-wide beam pattern. IP69K rated — the most premium headlight for the GT 650.', price:11200, oldPrice:null, emoji:'💡', badge:'new', specs:['German Made','Micro-Lens','IP69K','Ultra-Wide'], stars:5, reviews:61, stock:7},
    {id:'p10', image:'https://images.unsplash.com/photo-1503376780353-7e6692767b70?w=600&h=400&fit=crop&q=80', cat:'brakes', brand:'RCB', name:'Hydraulic S1 Front Brake System', desc:'RCB Hydraulic S1 radial master cylinder with braided stainless lines. Improved lever feel, shorter stops, fade-free braking.', price:7499, oldPrice:8999, emoji:'🛞', badge:'hot', specs:['Radial M/C','Braided Line','GT 650 Fit','S1 Series'], stars:5, reviews:174, stock:20},
    {id:'p11', image:'https://images.unsplash.com/photo-1566933293069-b55c7f326dd4?w=600&h=400&fit=crop&q=80', cat:'brakes', brand:'RCB', name:'Hydraulic S1 Rear Brake Kit', desc:'Complete RCB S1 rear kit with adjustable lever-feel. Includes braided line, banjo bolts, copper crush washers, and bleeding kit.', price:5299, oldPrice:null, emoji:'🛞', badge:'new', specs:['Adjustable Bite','Complete Kit','Braided Line','Bolt-On'], stars:4, reviews:87, stock:16},
    {id:'p12', image:'https://images.unsplash.com/photo-1591293836027-8b3ababd4aced?w=600&h=400&fit=crop&q=80', cat:'brakes', brand:'Galfer', name:'Wave Rotor Brake Discs — Front Pair', desc:'SS wave-pattern floating rotors. 30% better heat dissipation, less fade. 300mm OEM spec. Sold as a complete front pair.', price:9999, oldPrice:11499, emoji:'🛞', badge:'sale', specs:['Wave Rotor','SS 304','300mm OEM','2pc Pair'], stars:5, reviews:139, stock:9},
  ]
};

(async () => {
  const pw = await bcrypt.hash('admin123', 10);
  db.users.push({ id:uuidv4(), name:'GT Spares Admin', email:'admin@gtspares.in', phone:'9876543210', password:pw, role:'admin', wishlist:[], createdAt:new Date().toISOString() });
  console.log('✅ Admin seeded: admin@gtspares.in / admin123');
})();

// ─── Helpers ──────────────────────────────────────────────────────────
const safe = u => ({id:u.id,name:u.name,email:u.email,phone:u.phone,role:u.role,wishlist:u.wishlist||[],createdAt:u.createdAt});
const getCart = uid => { if(!db.cart[uid]) db.cart[uid]=[]; return db.cart[uid]; };
const enrichCart = uid => {
  const items = getCart(uid).map(c=>({...c,product:db.products.find(p=>p.id===c.productId)})).filter(c=>c.product);
  const sub = items.reduce((a,i)=>a+i.product.price*i.qty,0);
  const ship = sub>=2999?0:199;
  return { items, subtotal:sub, shipping:ship, total:sub+ship, count:items.reduce((a,i)=>a+i.qty,0) };
};
const PROMOS = {'GT650':10,'GT20':20,'FIRSTRIDE':15,'NEWRIDER':12,'REKING':25};

// ─── Auth ─────────────────────────────────────────────────────────────
function auth(req,res,next){
  const h=req.headers.authorization;
  if(!h||!h.startsWith('Bearer ')) return res.status(401).json({error:'No token'});
  try{req.user=jwt.verify(h.split(' ')[1],JWT_SECRET);next();}
  catch{res.status(401).json({error:'Invalid token'});}
}
function admin(req,res,next){ if(req.user?.role!=='admin') return res.status(403).json({error:'Admin only'}); next(); }

// ── AUTH ROUTES ────────────────────────────────────────────────────────
app.post('/api/auth/register', async(req,res)=>{
  const{name,email,password,phone}=req.body;
  if(!name||!email||!password) return res.status(400).json({error:'Name, email and password required'});
  if(password.length<6) return res.status(400).json({error:'Password min 6 characters'});
  if(db.users.find(u=>u.email.toLowerCase()===email.toLowerCase())) return res.status(409).json({error:'Email already registered'});
  const pw=await bcrypt.hash(password,10);
  const u={id:uuidv4(),name:name.trim(),email:email.toLowerCase().trim(),phone:phone||'',password:pw,role:'customer',wishlist:[],createdAt:new Date().toISOString()};
  db.users.push(u);
  const token=jwt.sign({id:u.id,email:u.email,role:u.role},JWT_SECRET,{expiresIn:'7d'});
  res.status(201).json({token,user:safe(u)});
});

app.post('/api/auth/login', async(req,res)=>{
  const{email,password}=req.body;
  if(!email||!password) return res.status(400).json({error:'Email and password required'});
  const u=db.users.find(u=>u.email.toLowerCase()===email.toLowerCase());
  if(!u||!await bcrypt.compare(password,u.password)) return res.status(401).json({error:'Invalid email or password'});
  const token=jwt.sign({id:u.id,email:u.email,role:u.role},JWT_SECRET,{expiresIn:'7d'});
  res.json({token,user:safe(u)});
});

app.get('/api/auth/me', auth,(req,res)=>{
  const u=db.users.find(u=>u.id===req.user.id);
  if(!u) return res.status(404).json({error:'Not found'});
  res.json({user:safe(u)});
});

app.put('/api/auth/profile', auth, async(req,res)=>{
  const u=db.users.find(u=>u.id===req.user.id);
  if(!u) return res.status(404).json({error:'Not found'});
  const{name,phone,password}=req.body;
  if(name) u.name=name.trim();
  if(phone) u.phone=phone.trim();
  if(password&&password.length>=6) u.password=await bcrypt.hash(password,10);
  res.json({user:safe(u)});
});

// ── PRODUCTS ──────────────────────────────────────────────────────────
app.get('/api/products',(req,res)=>{
  const{cat,search,sort,badge}=req.query;
  let list=[...db.products];
  if(cat&&cat!=='all') list=list.filter(p=>p.cat===cat);
  if(badge) list=list.filter(p=>p.badge===badge);
  if(search){const q=search.toLowerCase();list=list.filter(p=>p.name.toLowerCase().includes(q)||p.brand.toLowerCase().includes(q)||p.desc.toLowerCase().includes(q));}
  if(sort==='price_asc') list.sort((a,b)=>a.price-b.price);
  else if(sort==='price_desc') list.sort((a,b)=>b.price-a.price);
  else if(sort==='rating') list.sort((a,b)=>b.stars-a.stars||b.reviews-a.reviews);
  else if(sort==='newest') list.sort((a,b)=>(b.badge==='new')-(a.badge==='new'));
  else if(sort==='discount') list.sort((a,b)=>{const ad=a.oldPrice?(a.oldPrice-a.price)/a.oldPrice:0,bd=b.oldPrice?(b.oldPrice-b.price)/b.oldPrice:0;return bd-ad;});
  else list.sort((a,b)=>(b.badge==='hot')-(a.badge==='hot')||b.reviews-a.reviews);
  res.json({products:list,total:list.length});
});

app.get('/api/products/:id',(req,res)=>{
  const p=db.products.find(x=>x.id===req.params.id);
  if(!p) return res.status(404).json({error:'Not found'});
  const rev=db.reviews.filter(r=>r.productId===req.params.id).sort((a,b)=>new Date(b.createdAt)-new Date(a.createdAt));
  res.json({...p,customerReviews:rev});
});

// ── WISHLIST ──────────────────────────────────────────────────────────
app.get('/api/wishlist',auth,(req,res)=>{
  const u=db.users.find(u=>u.id===req.user.id);
  res.json({items:(u.wishlist||[]).map(id=>db.products.find(p=>p.id===id)).filter(Boolean)});
});
app.post('/api/wishlist/:pid',auth,(req,res)=>{
  const u=db.users.find(u=>u.id===req.user.id);
  if(!u.wishlist) u.wishlist=[];
  const i=u.wishlist.indexOf(req.params.pid);
  let action;
  if(i===-1){u.wishlist.push(req.params.pid);action='added';}
  else{u.wishlist.splice(i,1);action='removed';}
  res.json({action,wishlist:u.wishlist});
});

// ── CART ──────────────────────────────────────────────────────────────
app.get('/api/cart',auth,(req,res)=>res.json(enrichCart(req.user.id)));
app.post('/api/cart/add',auth,(req,res)=>{
  const{productId,qty=1}=req.body;
  const p=db.products.find(x=>x.id===productId);
  if(!p) return res.status(404).json({error:'Product not found'});
  if(p.stock===0) return res.status(400).json({error:'Out of stock'});
  const cart=getCart(req.user.id);
  const ex=cart.find(i=>i.productId===productId);
  if(ex) ex.qty=Math.min(ex.qty+qty,p.stock);
  else cart.push({id:uuidv4(),productId,qty:Math.min(qty,p.stock),addedAt:new Date().toISOString()});
  res.json({message:'Added',cartCount:enrichCart(req.user.id).count});
});
app.put('/api/cart/:itemId',auth,(req,res)=>{
  const cart=getCart(req.user.id);
  const item=cart.find(i=>i.id===req.params.itemId);
  if(!item) return res.status(404).json({error:'Not found'});
  if(req.body.qty<=0) cart.splice(cart.indexOf(item),1);
  else{const p=db.products.find(x=>x.id===item.productId);item.qty=Math.min(req.body.qty,p?.stock||99);}
  res.json(enrichCart(req.user.id));
});
app.delete('/api/cart/:itemId',auth,(req,res)=>{
  const cart=getCart(req.user.id);
  const i=cart.findIndex(x=>x.id===req.params.itemId);
  if(i===-1) return res.status(404).json({error:'Not found'});
  cart.splice(i,1);
  res.json(enrichCart(req.user.id));
});
app.delete('/api/cart',auth,(req,res)=>{db.cart[req.user.id]=[];res.json({message:'Cleared'});});
app.post('/api/cart/promo',auth,(req,res)=>{
  const code=(req.body.code||'').toUpperCase().trim();
  if(!PROMOS[code]) return res.status(400).json({error:'Invalid promo code'});
  const{subtotal}=enrichCart(req.user.id);
  res.json({code,percent:PROMOS[code],discountAmount:Math.round(subtotal*PROMOS[code]/100),message:`${PROMOS[code]}% discount applied!`});
});

// ── ORDERS ────────────────────────────────────────────────────────────
app.post('/api/orders',auth,(req,res)=>{
  const{address,paymentMethod,deliveryType,promoCode,discountAmount=0}=req.body;
  if(!address||!paymentMethod) return res.status(400).json({error:'Address and payment required'});
  const c=enrichCart(req.user.id);
  if(!c.items.length) return res.status(400).json({error:'Cart empty'});
  const items=c.items.map(i=>({productId:i.productId,name:i.product.name,brand:i.product.brand,emoji:i.product.emoji,price:i.product.price,qty:i.qty,subtotal:i.product.price*i.qty}));
  const delExtra={standard:0,express:299,overnight:599};
  const shipping=c.subtotal>=2999?delExtra[deliveryType]||0:199+(delExtra[deliveryType]||0);
  const discount=Math.min(Number(discountAmount)||0,c.subtotal);
  const total=c.subtotal+shipping-discount;
  const delDays={standard:7,express:3,overnight:1};
  const order={
    id:'GTS-'+uuidv4().slice(0,8).toUpperCase(),
    userId:req.user.id,userName:db.users.find(u=>u.id===req.user.id)?.name,
    items,address,paymentMethod,deliveryType:deliveryType||'standard',
    subtotal:c.subtotal,shipping,discount,promoCode:promoCode||null,total,
    status:'confirmed',placedAt:new Date().toISOString(),
    estimatedDelivery:new Date(Date.now()+(delDays[deliveryType]||6)*86400000).toISOString(),
    statusHistory:[{status:'confirmed',time:new Date().toISOString()}]
  };
  db.orders.unshift(order);
  db.cart[req.user.id]=[];
  items.forEach(i=>{const p=db.products.find(x=>x.id===i.productId);if(p) p.stock=Math.max(0,p.stock-i.qty);});
  res.status(201).json({order});
});
app.get('/api/orders',auth,(req,res)=>res.json({orders:db.orders.filter(o=>o.userId===req.user.id)}));
app.get('/api/orders/:id',auth,(req,res)=>{
  const o=db.orders.find(o=>o.id===req.params.id&&(o.userId===req.user.id||req.user.role==='admin'));
  if(!o) return res.status(404).json({error:'Not found'});
  res.json({order:o});
});

// ── REVIEWS ───────────────────────────────────────────────────────────
app.post('/api/products/:id/reviews',auth,(req,res)=>{
  const{rating,comment}=req.body;
  if(!rating||!comment) return res.status(400).json({error:'Rating and comment required'});
  if(!db.products.find(p=>p.id===req.params.id)) return res.status(404).json({error:'Product not found'});
  if(db.reviews.find(r=>r.productId===req.params.id&&r.userId===req.user.id)) return res.status(409).json({error:'Already reviewed'});
  const u=db.users.find(u=>u.id===req.user.id);
  const rev={id:uuidv4(),productId:req.params.id,userId:req.user.id,userName:u.name,rating:parseInt(rating),comment:comment.trim(),createdAt:new Date().toISOString()};
  db.reviews.push(rev);
  res.status(201).json({review:rev});
});
app.get('/api/products/:id/reviews',(req,res)=>{
  const rev=db.reviews.filter(r=>r.productId===req.params.id).sort((a,b)=>new Date(b.createdAt)-new Date(a.createdAt));
  res.json({reviews:rev,count:rev.length});
});

// ── ADMIN ─────────────────────────────────────────────────────────────
app.get('/api/admin/stats',auth,admin,(req,res)=>{
  const rev=db.orders.reduce((a,o)=>a+o.total,0);
  const byStatus=db.orders.reduce((acc,o)=>{acc[o.status]=(acc[o.status]||0)+1;return acc;},{});
  res.json({totalRevenue:rev,totalOrders:db.orders.length,totalUsers:db.users.length,totalProducts:db.products.length,totalReviews:db.reviews.length,byStatus,recentOrders:db.orders.slice(0,10)});
});
app.get('/api/admin/orders',auth,admin,(req,res)=>res.json({orders:db.orders,total:db.orders.length}));
app.patch('/api/admin/orders/:id/status',auth,admin,(req,res)=>{
  const o=db.orders.find(o=>o.id===req.params.id);
  if(!o) return res.status(404).json({error:'Not found'});
  o.status=req.body.status;
  o.statusHistory.push({status:req.body.status,time:new Date().toISOString()});
  res.json({order:o});
});
app.get('/api/admin/users',auth,admin,(req,res)=>{
  res.json({users:db.users.map(u=>({...safe(u),orderCount:db.orders.filter(o=>o.userId===u.id).length}))});
});
app.post('/api/admin/products',auth,admin,(req,res)=>{
  const p={id:'p'+uuidv4().slice(0,6),stars:5,reviews:0,stock:10,...req.body};
  db.products.push(p);res.status(201).json({product:p});
});
app.put('/api/admin/products/:id',auth,admin,(req,res)=>{
  const i=db.products.findIndex(p=>p.id===req.params.id);
  if(i===-1) return res.status(404).json({error:'Not found'});
  db.products[i]={...db.products[i],...req.body,id:req.params.id};
  res.json({product:db.products[i]});
});
app.delete('/api/admin/products/:id',auth,admin,(req,res)=>{
  const i=db.products.findIndex(p=>p.id===req.params.id);
  if(i===-1) return res.status(404).json({error:'Not found'});
  db.products.splice(i,1);res.json({message:'Deleted'});
});

app.get('/api/health',(req,res)=>res.json({status:'ok',uptime:process.uptime(),service:'GT__SPARES',timestamp:new Date().toISOString()}));
app.use((req,res)=>res.status(404).json({error:'Not found'}));
app.use((err,req,res,next)=>{console.error(err);res.status(500).json({error:'Server error'});});

app.listen(PORT,'0.0.0.0',()=>{
  console.log(`🏍️  GT__SPARES running on port ${PORT}`);
});
module.exports=app;
