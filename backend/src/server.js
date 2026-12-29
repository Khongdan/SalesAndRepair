/**
 * Điểm khởi động (entry point) của ứng dụng Sales & Repair (Unified App).
 * Phục vụ đồng thời:
 *  - REST API tại /api/... và <APP_BASE_PATH>/api/... (vd: /shop/api/...)
 *  - Ảnh upload tĩnh tại /uploads/... và <APP_BASE_PATH>/uploads/...
 *  - Giao diện React SPA (khi đã build vào public/frontend) tại <APP_BASE_PATH>/
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');

const { apiLimiter } = require('./middleware/rateLimiter');
const sanitizeInput = require('./middleware/sanitize');

const healthRoutes = require('./routes/health.routes');
const userRoutes = require('./routes/user.routes');
const roleRoutes = require('./routes/role.routes');
const categoryRoutes = require('./routes/category.routes');
const productRoutes = require('./routes/product.routes');
const inventoryRoutes = require('./routes/inventory.routes');
const invoicePhotoRoutes = require('./routes/invoicePhoto.routes');
const customerRoutes = require('./routes/customer.routes');
const saleRoutes = require('./routes/sale.routes');
const serviceCatalogRoutes = require('./routes/serviceCatalog.routes');
const deviceRoutes = require('./routes/device.routes');
const repairRoutes = require('./routes/repair.routes');
const reportRoutes = require('./routes/report.routes');
const warrantyRoutes = require('./routes/warranty.routes');
const activityLogRoutes = require('./routes/activityLog.routes');
const storeSettingsRoutes = require('./routes/storeSettings.routes');
const uploadRoutes = require('./routes/upload.routes');
const importRoutes = require('./routes/import.routes');
const publicRoutes = require('./routes/public.routes');
const scanSessionRoutes = require('./routes/scanSession.routes');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

const app = express();
app.set('trust proxy', 1);

// Chuẩn hóa base path (vd: "/shop/" -> "/shop", "/" -> "")
const rawBasePath = (process.env.APP_BASE_PATH || '/shop').trim();
const APP_BASE_PATH = rawBasePath === '/' ? '' : `/${rawBasePath.replace(/^\/+|\/+$/g, '')}`;

// ---------- Bảo mật ----------
// Tắt CSP mặc định của helmet để React SPA tải được Google Fonts, script khởi
// tạo theme nội tuyến ở <head>, canvas QR và ảnh VietQR mà không bị chặn.
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false,
}));

const allowedOrigins = process.env.ALLOWED_ORIGINS
  ? process.env.ALLOWED_ORIGINS.split(',').map((o) => o.trim()).filter(Boolean)
  : null;
app.use(cors({
  origin: allowedOrigins && allowedOrigins.length > 0 ? allowedOrigins : true,
  credentials: true,
}));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(sanitizeInput);
app.use(morgan('dev'));

// ---------- Ảnh upload tĩnh (/uploads và /shop/uploads) ----------
const uploadsDir = path.join(__dirname, '..', 'public', 'uploads');
const uploadsMiddleware = [
  helmet.crossOriginResourcePolicy({ policy: 'cross-origin' }),
  express.static(uploadsDir),
];
app.use('/uploads', ...uploadsMiddleware);
if (APP_BASE_PATH) {
  app.use(`${APP_BASE_PATH}/uploads`, ...uploadsMiddleware);
}

// ---------- REST API Router (/api và /shop/api) ----------
const apiRouter = express.Router();
apiRouter.use(apiLimiter);
apiRouter.use('/health', healthRoutes);
apiRouter.use('/users', userRoutes);
apiRouter.use('/roles', roleRoutes);
apiRouter.use('/categories', categoryRoutes);
apiRouter.use('/products', productRoutes);
apiRouter.use('/inventory', inventoryRoutes);
apiRouter.use('/invoice-photos', invoicePhotoRoutes);
apiRouter.use('/customers', customerRoutes);
apiRouter.use('/sales', saleRoutes);
apiRouter.use('/repair-services', serviceCatalogRoutes);
apiRouter.use('/devices', deviceRoutes);
apiRouter.use('/repairs', repairRoutes);
apiRouter.use('/reports', reportRoutes);
apiRouter.use('/warranty', warrantyRoutes);
apiRouter.use('/activity-logs', activityLogRoutes);
apiRouter.use('/store-settings', storeSettingsRoutes);
apiRouter.use('/uploads', uploadRoutes);
apiRouter.use('/imports', importRoutes);
apiRouter.use('/public', publicRoutes);
apiRouter.use('/scan-sessions', scanSessionRoutes);

app.use('/api', apiRouter);
if (APP_BASE_PATH) {
  app.use(`${APP_BASE_PATH}/api`, apiRouter);
}

// ---------- Phục vụ Frontend SPA (khi chạy trong 1 Docker image hợp nhất) ----------
const frontendDistDir = process.env.FRONTEND_DIST_DIR
  ? path.resolve(process.env.FRONTEND_DIST_DIR)
  : path.join(__dirname, '..', 'public', 'frontend');
const frontendIndexFile = path.join(frontendDistDir, 'index.html');
const hasFrontendBuild = fs.existsSync(frontendIndexFile);

if (hasFrontendBuild) {
  const targetHome = APP_BASE_PATH ? `${APP_BASE_PATH}/` : '/';

  if (APP_BASE_PATH) {
    app.get('/', (req, res) => res.redirect(302, targetHome));
    app.get(/^\/Sales?AndRepair(\/.*)?$/i, (req, res) => res.redirect(301, targetHome));
    app.use(APP_BASE_PATH, express.static(frontendDistDir, { index: 'index.html', redirect: false }));
    app.get([APP_BASE_PATH, `${APP_BASE_PATH}/*`], (req, res, next) => {
      if (req.path.startsWith(`${APP_BASE_PATH}/api/`) || req.path.startsWith(`${APP_BASE_PATH}/uploads/`)) {
        return next();
      }
      return res.sendFile(frontendIndexFile);
    });
  } else {
    app.get(/^\/(shop|Sales?AndRepair)(\/.*)?$/i, (req, res) => res.redirect(301, '/'));
    app.use(express.static(frontendDistDir, { index: 'index.html' }));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/')) {
        return next();
      }
      return res.sendFile(frontendIndexFile);
    });
  }
} else {
  app.get('/', (req, res) => {
    res.json({
      success: true,
      message: 'Sales & Repair Management API đang chạy (chế độ dev tách riêng frontend)',
      data: { docs: '/api/health' },
    });
  });
}

// ---------- Error handling ----------
app.use(notFoundHandler);
app.use(errorHandler);

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`🚀 Sales & Repair App đang chạy tại http://localhost:${PORT}${hasFrontendBuild ? (APP_BASE_PATH ? `${APP_BASE_PATH}/` : '/') : ''}`);
});

process.on('unhandledRejection', (reason) => {
  console.error('⚠️  Unhandled Promise Rejection:', reason);
});
process.on('uncaughtException', (err) => {
  console.error('⚠️  Uncaught Exception:', err);
  process.exit(1);
});
