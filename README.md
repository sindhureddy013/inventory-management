# Enhanced Inventory Management App

This version adds the SOW features requested for the small business inventory website, excluding barcode scanning:

- Product and category management
- Supplier management
- Stock-in / stock-out tracking
- Sales and purchase history
- Dashboard analytics and alerts
- Overstock / understock signals
- Sales trend visualization
- Historical stock movement analysis
- Branch-wise stock tracking
- Stock transfer between branches
- Admin and staff role-based access
- Improved UI and richer navigation

## Run

### Server
```bash
cd server
npm install
npm run init-db
npm run dev
```

### Client
```bash
cd client
npm install
npm run dev
```

Open `http://localhost:5173`

## Demo logins
- admin / admin123
- staff / staff123
