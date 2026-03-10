# EditableGridView — PowerApps PCF Component

A **fully-featured editable grid** PowerApps Component Framework (PCF) control for SharePoint list data (and Dataverse tables) with a polished Fluent UI-inspired design.

---

## ✨ Features

| Feature | Description |
|---|---|
| **Inline Editing** | Click or double-click any cell to edit it in-place |
| **Keyboard Navigation** | `Enter` moves down, `Tab`/`Shift+Tab` moves right/left, `Escape` cancels |
| **Sort** | Click any column header to sort ascending/descending |
| **Search** | Real-time full-text search across all columns |
| **Add Row** | Add blank new rows at the top of the grid |
| **Delete Row** | Delete individual rows or bulk-delete selected rows |
| **Select All** | Header checkbox to select/deselect all visible rows |
| **Revert Changes** | Per-row revert button to undo unsaved edits |
| **Save / Discard** | Batch save or discard all pending changes |
| **Pagination** | Configurable page size with smart page number rendering |
| **CSV Export** | One-click export of filtered data to a CSV file |
| **Change Indicators** | Dirty rows highlighted in amber; changed cells marked with a dot |
| **Empty State** | Friendly empty state when no data source is connected |
| **Theming** | Configurable primary colour via component property |
| **Accessibility** | ARIA labels, keyboard-focus rings, high-contrast media query support |
| **Responsive** | Toolbar collapses on small screens |

---

## 📁 Project Structure

```
EditableGridView/
├── dist/
│   └── EditableGridView_1_0_0_0_managed.zip  # Pre-built managed solution (ready to import)
├── EditableGridView/                  # PCF control source
│   ├── ControlManifest.Input.xml      # Component manifest (inputs, dataset, resources)
│   ├── index.ts                       # Main TypeScript implementation
│   ├── types/
│   │   └── ComponentFramework.d.ts    # ComponentFramework namespace declarations
│   ├── css/
│   │   └── EditableGridView.css       # Fluent UI-inspired stylesheet
│   └── generated/
│       └── ManifestTypes.d.ts         # Auto-generated type definitions
├── Solution/
│   ├── solution.xml                   # Power Platform solution manifest (Managed=1)
│   └── [Content_Types].xml            # OPC content-types for the ZIP package
├── scripts/
│   └── build-solution.js              # Node.js script: compile + pack solution ZIP
├── package.json                       # npm dependencies & scripts
├── tsconfig.json                      # TypeScript configuration
├── EditableGridView.pcfproj           # PCF project file
└── .gitignore
```

---

## ⚙️ Configuration Properties

| Property | Type | Default | Description |
|---|---|---|---|
| `allowAddNew` | TwoOptions | `true` | Show the **+ Add Row** button |
| `allowDelete` | TwoOptions | `true` | Show row-level and bulk **Delete** buttons |
| `allowEdit` | TwoOptions | `true` | Allow inline cell editing |
| `enableSearch` | TwoOptions | `true` | Show the search / filter input |
| `enableExport` | TwoOptions | `true` | Show the **Export CSV** button |
| `pageSize` | Whole Number | `10` | Number of rows per page |
| `primaryColor` | Single Line Text | `#0078d4` | Accent color (any valid CSS color) |
| `sampleDataSet` | DataSet | — | **Connect to your SharePoint list or Dataverse table** |

---

## 🚀 Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) v18+
- [Microsoft Power Platform CLI (PAC)](https://aka.ms/power-platform-cli)

### Build (PCF bundle only)

```bash
npm install
npm run build
```

### Build Managed Solution ZIP

```bash
npm install
npm run build:solution
```

This compiles the PCF control and packages everything into a ready-to-import managed solution:

```
dist/EditableGridView_1_0_0_0_managed.zip
```

> **TIP:** A pre-built managed solution ZIP is already committed in the [`dist/`](dist/) folder — you can import it directly without building locally.

### Run in Test Harness

```bash
npm start
```

This opens a local test harness at `http://localhost:8181` where you can supply mock data.

### Import the Managed Solution into Power Platform

1. Go to [https://make.powerapps.com](https://make.powerapps.com)
2. Select your environment
3. Navigate to **Solutions** → **Import solution**
4. Upload `dist/EditableGridView_1_0_0_0_managed.zip`
5. Follow the import wizard — no publisher or dependency configuration is required
6. After import, the `TSematho.EditableGridView` PCF control is available in:
   - **Canvas Apps** — Add Component → Code components → Editable Grid View
   - **Model-Driven Apps** — Component configuration on any view/grid

---

## 💡 Usage in Power Apps / SharePoint

1. Import the solution into your Power Platform environment.
2. In a **Canvas App**, insert the component and set the `sampleDataSet` property to your SharePoint list data source.
3. In a **Model-Driven App**, add the component to a view or grid via the component library.
4. Configure the input properties (colours, permissions) via the component panel.

---

## 🎨 UI/UX Design Decisions

- **Fluent UI tokens** — spacing, radius, shadow, and colour tokens mirror the Microsoft Fluent Design System so the grid feels native inside Power Apps and SharePoint.
- **Sticky header** — column headers stay visible while scrolling through large lists.
- **Lazy focus** — when a new row is added, the first cell is automatically focused so the user can start typing immediately.
- **Smart pagination** — ellipsis (`…`) collapses long page ranges; only the neighbourhood of the current page is shown.
- **Status bar** — transient feedback messages (save success, delete confirmation, export done) auto-dismiss after 4 seconds.
- **High contrast** — a `forced-colors: active` media query ensures the component remains usable in Windows High Contrast mode.

---

## 📄 License

MIT
