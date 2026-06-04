const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');

const { login } = require('../controllers/authController');
const productCtrl = require('../controllers/productController');
const clientCtrl = require('../controllers/clientController');
const saleCtrl = require('../controllers/saleController');
const expenseCtrl = require('../controllers/expenseController');
const debtCtrl = require('../controllers/debtController');
const dashCtrl = require('../controllers/dashboardController');
const aiCtrl = require('../controllers/aiController');
const groupCtrl = require('../controllers/groupController');

// Auth
router.post('/auth/login', login);

// Himoyalangan routelar
router.use(auth);

// Dashboard
router.get('/dashboard', dashCtrl.getDashboard);

// Mahsulotlar
router.get('/products', productCtrl.getAll);
router.get('/products/:id', productCtrl.getOne);
router.post('/products', productCtrl.create);
router.put('/products/:id', productCtrl.update);
router.delete('/products/:id', productCtrl.remove);

// Mijozlar
router.get('/clients', clientCtrl.getAll);
router.get('/clients/:id', clientCtrl.getOne);
router.post('/clients', clientCtrl.create);
router.put('/clients/:id', clientCtrl.update);
router.delete('/clients/:id', clientCtrl.remove);

// Sotuvlar
router.get('/sales', saleCtrl.getAll);
router.get('/sales/:id', saleCtrl.getOne);
router.post('/sales', saleCtrl.create);

// Chiqimlar
router.get('/expenses', expenseCtrl.getAll);
router.post('/expenses', expenseCtrl.create);
router.delete('/expenses/:id', expenseCtrl.remove);

// Qarzdorlik
router.get('/debts', debtCtrl.getAllDebts);
router.get('/debts/:id', debtCtrl.getClientDebt);
router.post('/debts/pay', debtCtrl.payDebt);

// AI Parser
router.post('/ai/parse', aiCtrl.parseText);
router.post('/ai/sale', aiCtrl.createAiSale);

// Guruhlar (3-bosqich)
router.get('/groups', groupCtrl.getAll);
router.post('/groups', groupCtrl.add);
router.delete('/groups/:id', groupCtrl.remove);
router.get('/groups/logs', groupCtrl.getLogs);

module.exports = router;
