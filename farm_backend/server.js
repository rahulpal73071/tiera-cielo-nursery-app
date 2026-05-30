// ============================================================
//  FARM MANAGER BACKEND — server.js
//  Node.js + Express + NeDB (embedded, no native deps)
//  Port: 3000
// ============================================================

const express = require('express');
const cors = require('cors');
const multer = require('multer');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const Datastore = require('nedb-promises');

const app = express();
const PORT = 3000;
const JWT_SECRET = 'farm_manager_secret_2024';

// ─── Ensure required directories exist ───────────────────────
const UPLOADS_DIR = path.join(__dirname, 'uploads');
const DB_DIR      = path.join(__dirname, 'db');
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
if (!fs.existsSync(DB_DIR))      fs.mkdirSync(DB_DIR,      { recursive: true });

// ─── Middleware ───────────────────────────────────────────────
app.use(cors());
app.use(express.json());
app.use('/uploads', express.static(UPLOADS_DIR));

// ─── Database Collections ─────────────────────────────────────
const db = {
  users:      Datastore.create({ filename: path.join(DB_DIR, 'users.db'),    autoload: true }),
  farms:      Datastore.create({ filename: path.join(DB_DIR, 'farms.db'),      autoload: true }),
  inventory:  Datastore.create({ filename: path.join(DB_DIR, 'inventory.db'),  autoload: true }),
  products:   Datastore.create({ filename: path.join(DB_DIR, 'products.db'),   autoload: true }),
  nursery:    Datastore.create({ filename: path.join(DB_DIR, 'nursery.db'),    autoload: true }),
  activities: Datastore.create({ filename: path.join(DB_DIR, 'activities.db'), autoload: true }),
  taskPhotos: Datastore.create({ filename: path.join(DB_DIR, 'taskphotos.db'), autoload: true }),
  sprays:     Datastore.create({ filename: path.join(DB_DIR, 'sprays.db'),     autoload: true }),
};

// ─── Multer — Image Upload ────────────────────────────────────
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOADS_DIR),
  filename:    (req, file, cb) => cb(null, `${uuidv4()}${path.extname(file.originalname)}`),
});
const upload = multer({ storage, limits: { fileSize: 10 * 1024 * 1024 } });

// ─── Auth Middleware ──────────────────────────────────────────
function authMiddleware(req, res, next) {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'No token' });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Invalid token' });
  }
}

function adminOnly(req, res, next) {
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Admin only' });
  next();
}

// ─── Seed Data ────────────────────────────────────────────────
async function seedDatabase() {
  const count = await db.users.count({});
  if (count > 0) return;

  console.log('Seeding database...');

  // Users
  const adminPass = await bcrypt.hash('admin123', 10);
  const workerPass = await bcrypt.hash('worker123', 10);
  await db.users.insert([
    { _id: 'admin1', name: 'Rajesh Kumar', email: 'admin@farm.com', password: adminPass, role: 'admin', createdAt: new Date() },
    { _id: 'worker1', name: 'Suresh Yadav', email: 'worker@farm.com', password: workerPass, role: 'worker', createdAt: new Date() },
  ]);

  // Farms
  const farm1 = await db.farms.insert({
    name: 'Green Valley Farm',
    location: 'Kanpur, UP',
    description: 'Primary capsicum and tomato production farm. 5 acres.',
    area: '5 acres',
    createdAt: new Date(),
    createdBy: 'admin1',
  });
  const farm2 = await db.farms.insert({
    name: 'Sunrise Nursery Block',
    location: 'Unnao, UP',
    description: 'Plug-tray seedling nursery for capsicum and chilli production.',
    area: '2 acres',
    createdAt: new Date(),
    createdBy: 'admin1',
  });

  // Inventory
  await db.inventory.insert([
    { farmId: farm1._id, name: 'Capsicum Seedlings', category: 'seedlings', quantity: 5000, unit: 'plants', notes: 'Batch A - 30 day old', updatedAt: new Date() },
    { farmId: farm1._id, name: 'Neem Oil 1500ppm', category: 'biopesticide', quantity: 20, unit: 'liters', notes: 'For insect control @ 2ml/L', updatedAt: new Date() },
    { farmId: farm1._id, name: 'Carbendazim Fungicide', category: 'fungicide', quantity: 5, unit: 'kg', notes: '0.1% solution for damping off', updatedAt: new Date() },
    { farmId: farm1._id, name: 'NPK 19:19:19', category: 'fertilizer', quantity: 50, unit: 'kg', notes: 'Balanced fertilizer', updatedAt: new Date() },
    { farmId: farm1._id, name: 'Humic Acid', category: 'soil amendment', quantity: 10, unit: 'kg', notes: 'Root zone conditioner', updatedAt: new Date() },
    { farmId: farm2._id, name: 'Plug Trays (104 cell)', category: 'equipment', quantity: 200, unit: 'trays', notes: '', updatedAt: new Date() },
    { farmId: farm2._id, name: 'Coco-peat Media', category: 'growing media', quantity: 500, unit: 'kg', notes: 'Premium washed coco peat', updatedAt: new Date() },
  ]);

  // Products
  await db.products.insert([
    { farmId: farm1._id, name: 'Red Capsicum', category: 'vegetable', quantity: 1200, unit: 'kg', pricePerUnit: 80, description: 'Grade A fresh capsicum for local market', imageUrl: null, harvestDate: '2024-12-15', createdAt: new Date() },
    { farmId: farm1._id, name: 'Capsicum Seedlings (30-day)', category: 'seedling', quantity: 3500, unit: 'plants', pricePerUnit: 8, description: 'Ready-to-transplant capsicum plugs', imageUrl: null, harvestDate: null, createdAt: new Date() },
  ]);

  // Spray Schedule
  await db.sprays.insert([
    {
      type: 'spray',
      product: 'Neem Oil 1500ppm',
      concentration: '2ml per liter water',
      purpose: 'Insect control in nursery',
      repeatEveryDays: 8,
      lastDone: null,
      nextDue: new Date().toISOString().split('T')[0],
      notes: 'Bio-pesticide, safe for bees after drying',
      createdAt: new Date(),
    },
    {
      type: 'drench',
      product: 'Fungicide 0.1% solution',
      concentration: '0.1% solution',
      purpose: 'Control of fungal attack (damping off)',
      scheduleType: 'fixed_days', // day 7 and day 15 after germination
      daysAfterGermination: [7, 15],
      notes: 'Drench media thoroughly. Use Carbendazim or Metalaxyl.',
      createdAt: new Date(),
    }
  ]);

  // Activities
  await db.activities.insert([
    { type: 'spray', title: 'Neem Oil Spray Applied', description: 'Insect control spray completed on nursery trays', farmId: farm2._id, performedBy: 'worker1', createdAt: new Date(Date.now() - 2 * 86400000) },
    { type: 'drench', title: 'Fungicide Drench - Day 7', description: 'Carbendazim 0.1% drench applied to all trays', farmId: farm2._id, performedBy: 'worker1', createdAt: new Date(Date.now() - 1 * 86400000) },
    { type: 'harvest', title: 'Capsicum Harvest', description: '1200 kg Red Capsicum harvested from Block A', farmId: farm1._id, performedBy: 'admin1', createdAt: new Date() },
  ]);

  console.log('Database seeded successfully.');
}

// ────────────────────────────────────────────────────────────────
// AUTH ROUTES
// ────────────────────────────────────────────────────────────────

// POST /api/auth/login
app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'Email and password required' });
  const user = await db.users.findOne({ email });
  if (!user) return res.status(401).json({ error: 'Invalid credentials' });
  const valid = await bcrypt.compare(password, user.password);
  if (!valid) return res.status(401).json({ error: 'Invalid credentials' });
  const token = jwt.sign({ id: user._id, name: user.name, role: user.role, email: user.email }, JWT_SECRET, { expiresIn: '7d' });
  res.json({ token, user: { id: user._id, name: user.name, role: user.role, email: user.email } });
});

// POST /api/auth/register (admin only in production)
app.post('/api/auth/register', async (req, res) => {
  const { name, email, password, role } = req.body;
  const existing = await db.users.findOne({ email });
  if (existing) return res.status(400).json({ error: 'Email already registered' });
  const hashed = await bcrypt.hash(password, 10);
  const user = await db.users.insert({ name, email, password: hashed, role: role || 'worker', createdAt: new Date() });
  res.json({ id: user._id, name: user.name, role: user.role });
});

// ────────────────────────────────────────────────────────────────
// HOME / ACTIVITIES
// ────────────────────────────────────────────────────────────────

// GET /api/home/summary  — dashboard data
app.get('/api/home/summary', authMiddleware, async (req, res) => {
  const [activities, farms, products, nurseryTasks, sprays] = await Promise.all([
    db.activities.find({}).sort({ createdAt: -1 }).limit(10),
    db.farms.find({}),
    db.products.find({}),
    db.nursery.find({}).sort({ day: 1 }),
    db.sprays.find({}),
  ]);

  // Compute next spray due
  const spraySchedule = sprays.map(s => ({
    ...s,
    nextDue: s.nextDue || 'Schedule from germination date',
  }));

  // Overall nursery progress
  const doneTasks = nurseryTasks.filter(t => t.isDone).length;
  const totalTasks = 30;

  res.json({
    recentActivities: activities,
    farmCount: farms.length,
    productCount: products.length,
    nurseryProgress: { done: doneTasks, total: totalTasks },
    spraySchedule,
    quickStats: {
      totalSeedlings: (await db.inventory.find({ category: 'seedlings' })).reduce((a, b) => a + b.quantity, 0),
      totalFarms: farms.length,
      pendingTasks: nurseryTasks.filter(t => !t.isDone).length,
    }
  });
});

// POST /api/activities  — log an activity
app.post('/api/activities', authMiddleware, async (req, res) => {
  const { type, title, description, farmId } = req.body;
  const activity = await db.activities.insert({ type, title, description, farmId, performedBy: req.user.id, createdAt: new Date() });
  res.json(activity);
});

// ────────────────────────────────────────────────────────────────
// FARMS
// ────────────────────────────────────────────────────────────────

// GET /api/farms
app.get('/api/farms', authMiddleware, async (req, res) => {
  const farms = await db.farms.find({}).sort({ createdAt: -1 });
  res.json(farms);
});

// POST /api/farms  (admin only)
app.post('/api/farms', authMiddleware, adminOnly, async (req, res) => {
  const { name, location, description, area } = req.body;
  if (!name || !location) return res.status(400).json({ error: 'Name and location required' });
  const farm = await db.farms.insert({ name, location, description, area, createdAt: new Date(), createdBy: req.user.id });
  await db.activities.insert({ type: 'farm_created', title: `Farm Added: ${name}`, description: `New farm added at ${location}`, farmId: farm._id, performedBy: req.user.id, createdAt: new Date() });
  res.json(farm);
});

// PUT /api/farms/:id  (admin only)
app.put('/api/farms/:id', authMiddleware, adminOnly, async (req, res) => {
  const { name, location, description, area } = req.body;
  const updated = await db.farms.update({ _id: req.params.id }, { $set: { name, location, description, area, updatedAt: new Date() } }, { returnUpdatedDocs: true });
  res.json(updated);
});

// DELETE /api/farms/:id  (admin only)
app.delete('/api/farms/:id', authMiddleware, adminOnly, async (req, res) => {
  await db.farms.remove({ _id: req.params.id });
  res.json({ success: true });
});

// ────────────────────────────────────────────────────────────────
// FARM INVENTORY (things on each farm)
// ────────────────────────────────────────────────────────────────

// GET /api/farms/:farmId/inventory
app.get('/api/farms/:farmId/inventory', authMiddleware, async (req, res) => {
  const items = await db.inventory.find({ farmId: req.params.farmId }).sort({ category: 1 });
  res.json(items);
});

// POST /api/farms/:farmId/inventory  (admin only)
app.post('/api/farms/:farmId/inventory', authMiddleware, adminOnly, async (req, res) => {
  const { name, category, quantity, unit, notes } = req.body;
  const item = await db.inventory.insert({ farmId: req.params.farmId, name, category, quantity: Number(quantity), unit, notes, updatedAt: new Date() });
  await db.activities.insert({ type: 'inventory_added', title: `${name} added to farm`, description: `${quantity} ${unit} of ${name}`, farmId: req.params.farmId, performedBy: req.user.id, createdAt: new Date() });
  res.json(item);
});

// PUT /api/inventory/:id  (admin only — update quantity/details)
app.put('/api/inventory/:id', authMiddleware, adminOnly, async (req, res) => {
  const { name, category, quantity, unit, notes } = req.body;
  const updated = await db.inventory.update({ _id: req.params.id }, { $set: { name, category, quantity: Number(quantity), unit, notes, updatedAt: new Date() } }, { returnUpdatedDocs: true });
  res.json(updated);
});

// DELETE /api/inventory/:id  (admin only)
app.delete('/api/inventory/:id', authMiddleware, adminOnly, async (req, res) => {
  await db.inventory.remove({ _id: req.params.id });
  res.json({ success: true });
});

// ────────────────────────────────────────────────────────────────
// PRODUCTS
// ────────────────────────────────────────────────────────────────

// GET /api/products
app.get('/api/products', authMiddleware, async (req, res) => {
  const products = await db.products.find({}).sort({ createdAt: -1 });
  res.json(products);
});

// GET /api/products?farmId=xxx
app.get('/api/products/farm/:farmId', authMiddleware, async (req, res) => {
  const products = await db.products.find({ farmId: req.params.farmId });
  res.json(products);
});

// POST /api/products  (admin only)
app.post('/api/products', authMiddleware, adminOnly, upload.single('image'), async (req, res) => {
  const { farmId, name, category, quantity, unit, pricePerUnit, description, harvestDate } = req.body;
  const imageUrl = req.file ? `/uploads/${req.file.filename}` : null;
  const product = await db.products.insert({ farmId, name, category, quantity: Number(quantity), unit, pricePerUnit: Number(pricePerUnit), description, harvestDate, imageUrl, createdAt: new Date() });
  res.json(product);
});

// PUT /api/products/:id  (admin only)
app.put('/api/products/:id', authMiddleware, adminOnly, upload.single('image'), async (req, res) => {
  const { name, category, quantity, unit, pricePerUnit, description, harvestDate } = req.body;
  const updateData = { name, category, quantity: Number(quantity), unit, pricePerUnit: Number(pricePerUnit), description, harvestDate, updatedAt: new Date() };
  if (req.file) updateData.imageUrl = `/uploads/${req.file.filename}`;
  const updated = await db.products.update({ _id: req.params.id }, { $set: updateData }, { returnUpdatedDocs: true });
  res.json(updated);
});

// DELETE /api/products/:id
app.delete('/api/products/:id', authMiddleware, adminOnly, async (req, res) => {
  await db.products.remove({ _id: req.params.id });
  res.json({ success: true });
});

// ────────────────────────────────────────────────────────────────
// NURSERY — 30-day schedule tasks
// ────────────────────────────────────────────────────────────────

// GET /api/nursery/tasks  — get all 30 day task states
app.get('/api/nursery/tasks', authMiddleware, async (req, res) => {
  const tasks = await db.nursery.find({}).sort({ day: 1 });
  res.json(tasks);
});

// PUT /api/nursery/tasks/:day  — mark done, quality score
app.put('/api/nursery/tasks/:day', authMiddleware, async (req, res) => {
  const day = parseInt(req.params.day);
  const { isDone, qualityScore, notes } = req.body;
  const existing = await db.nursery.findOne({ day });
  if (existing) {
    const updated = await db.nursery.update({ day }, { $set: { isDone, qualityScore, notes, updatedAt: new Date(), updatedBy: req.user.id } }, { returnUpdatedDocs: true });
    res.json(updated);
  } else {
    const newTask = await db.nursery.insert({ day, isDone, qualityScore, notes, updatedAt: new Date(), updatedBy: req.user.id });
    res.json(newTask);
  }
  if (isDone) {
    await db.activities.insert({ type: 'nursery_task', title: `Day ${day} nursery task completed`, description: notes || `Day ${day} completed with quality ${qualityScore}/5`, farmId: null, performedBy: req.user.id, createdAt: new Date() });
  }
});

// POST /api/nursery/tasks/:day/photos  — upload progress photo
app.post('/api/nursery/tasks/:day/photos', authMiddleware, upload.single('photo'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No photo uploaded' });
  const day = parseInt(req.params.day);
  const { caption } = req.body;
  const photo = await db.taskPhotos.insert({
    day,
    imageUrl: `/uploads/${req.file.filename}`,
    caption: caption || '',
    uploadedBy: req.user.id,
    uploaderName: req.user.name,
    uploadedAt: new Date(),
  });
  await db.activities.insert({ type: 'photo_uploaded', title: `Progress photo uploaded for Day ${day}`, description: caption || 'Photo uploaded', farmId: null, performedBy: req.user.id, createdAt: new Date() });
  res.json(photo);
});

// GET /api/nursery/tasks/:day/photos
app.get('/api/nursery/tasks/:day/photos', authMiddleware, async (req, res) => {
  const photos = await db.taskPhotos.find({ day: parseInt(req.params.day) }).sort({ uploadedAt: -1 });
  res.json(photos);
});

// GET /api/nursery/sprays  — spray + drench schedule
app.get('/api/nursery/sprays', authMiddleware, async (req, res) => {
  const sprays = await db.sprays.find({});
  res.json(sprays);
});

// POST /api/nursery/sprays/:id/complete  — mark spray done
app.post('/api/nursery/sprays/:id/complete', authMiddleware, async (req, res) => {
  const spray = await db.sprays.findOne({ _id: req.params.id });
  if (!spray) return res.status(404).json({ error: 'Not found' });
  const today = new Date().toISOString().split('T')[0];
  let nextDue = null;
  if (spray.repeatEveryDays) {
    const next = new Date();
    next.setDate(next.getDate() + spray.repeatEveryDays);
    nextDue = next.toISOString().split('T')[0];
  }
  const updated = await db.sprays.update({ _id: req.params.id }, { $set: { lastDone: today, nextDue } }, { returnUpdatedDocs: true });
  await db.activities.insert({ type: 'spray_done', title: `${spray.product} applied`, description: `${spray.purpose}. Next due: ${nextDue || 'N/A'}`, farmId: null, performedBy: req.user.id, createdAt: new Date() });
  res.json(updated);
});

// ────────────────────────────────────────────────────────────────
// USERS (admin)
// ────────────────────────────────────────────────────────────────

// GET /api/users
app.get('/api/users', authMiddleware, adminOnly, async (req, res) => {
  const users = await db.users.find({}, { password: 0 });
  res.json(users);
});

// ─── Health ───────────────────────────────────────────────────
app.get('/api/health', (req, res) => res.json({ status: 'ok', time: new Date() }));

// ─── Start Server ─────────────────────────────────────────────
app.listen(PORT, async () => {
  await seedDatabase();
  console.log(`\n🌱 Farm Manager Backend running on http://localhost:${PORT}`);
  console.log('Default credentials:');
  console.log('  Admin:  admin@farm.com / admin123');
  console.log('  Worker: worker@farm.com / worker123\n');
});