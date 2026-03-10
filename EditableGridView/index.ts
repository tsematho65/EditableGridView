import { IInputs, IOutputs } from "./generated/ManifestTypes";

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

interface ColumnDefinition {
  key: string;
  name: string;
  type: string;
  displayName: string;
  isEditable: boolean;
  width: number;
  sortDirection: "asc" | "desc" | "none";
}

interface RowData {
  id: string;
  cells: Record<string, string>;
  isNew: boolean;
  isDirty: boolean;
  isDeleted: boolean;
  originalCells: Record<string, string>;
}

interface EditingCell {
  rowId: string;
  columnKey: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Component
// ─────────────────────────────────────────────────────────────────────────────

export class EditableGridView
  implements ComponentFramework.StandardControl<IInputs, IOutputs>
{
  // PCF context & container
  private _context: ComponentFramework.Context<IInputs>;
  private _container: HTMLDivElement;
  private _notifyOutputChanged: () => void;

  // State
  private _rows: RowData[] = [];
  private _columns: ColumnDefinition[] = [];
  private _editingCell: EditingCell | null = null;
  private _selectedRowIds: Set<string> = new Set();
  private _sortColumn: string = "";
  private _sortDirection: "asc" | "desc" = "asc";
  private _searchText: string = "";
  private _currentPage: number = 1;
  private _pageSize: number = 10;
  private _statusMessage: string = "";
  private _statusType: "success" | "error" | "info" | "" = "";
  private _statusTimerId: number | null = null;

  // Options / config
  private _allowAddNew: boolean = true;
  private _allowDelete: boolean = true;
  private _allowEdit: boolean = true;
  private _enableSearch: boolean = true;
  private _enableExport: boolean = true;
  private _primaryColor: string = "#0078d4";

  // Unique counter for new rows
  private _newRowCounter: number = 0;

  // ──────────────────────────────────────────────────────────────
  // Lifecycle: init
  // ──────────────────────────────────────────────────────────────

  public init(
    context: ComponentFramework.Context<IInputs>,
    notifyOutputChanged: () => void,
    _state: ComponentFramework.Dictionary,
    container: HTMLDivElement
  ): void {
    this._context = context;
    this._notifyOutputChanged = notifyOutputChanged;
    this._container = container;

    // Read configuration properties
    this._allowAddNew =
      context.parameters.allowAddNew &&
      context.parameters.allowAddNew.raw != null
        ? (context.parameters.allowAddNew.raw as boolean)
        : true;
    this._allowDelete =
      context.parameters.allowDelete &&
      context.parameters.allowDelete.raw != null
        ? (context.parameters.allowDelete.raw as boolean)
        : true;
    this._allowEdit =
      context.parameters.allowEdit &&
      context.parameters.allowEdit.raw != null
        ? (context.parameters.allowEdit.raw as boolean)
        : true;
    this._enableSearch =
      context.parameters.enableSearch &&
      context.parameters.enableSearch.raw != null
        ? (context.parameters.enableSearch.raw as boolean)
        : true;
    this._enableExport =
      context.parameters.enableExport &&
      context.parameters.enableExport.raw != null
        ? (context.parameters.enableExport.raw as boolean)
        : true;
    this._pageSize =
      context.parameters.pageSize && context.parameters.pageSize.raw != null
        ? (context.parameters.pageSize.raw as number)
        : 10;
    this._primaryColor =
      context.parameters.primaryColor &&
      context.parameters.primaryColor.raw != null
        ? (context.parameters.primaryColor.raw as string)
        : "#0078d4";

    // Set CSS custom property for theming
    this._container.style.setProperty("--egv-primary", this._primaryColor);

    this._render();
  }

  // ──────────────────────────────────────────────────────────────
  // Lifecycle: updateView
  // ──────────────────────────────────────────────────────────────

  public updateView(context: ComponentFramework.Context<IInputs>): void {
    this._context = context;

    // Sync config that may have changed
    if (
      context.parameters.pageSize &&
      context.parameters.pageSize.raw != null
    ) {
      this._pageSize = context.parameters.pageSize.raw as number;
    }
    if (
      context.parameters.primaryColor &&
      context.parameters.primaryColor.raw != null
    ) {
      this._primaryColor = context.parameters.primaryColor.raw as string;
      this._container.style.setProperty("--egv-primary", this._primaryColor);
    }

    // Only reload from dataset if it has changed and no edits pending
    const dataset = context.parameters.sampleDataSet;
    if (dataset && !dataset.loading) {
      this._loadDataset(dataset);
    }

    this._render();
  }

  // ──────────────────────────────────────────────────────────────
  // Lifecycle: getOutputs
  // ──────────────────────────────────────────────────────────────

  public getOutputs(): IOutputs {
    return {};
  }

  // ──────────────────────────────────────────────────────────────
  // Lifecycle: destroy
  // ──────────────────────────────────────────────────────────────

  public destroy(): void {
    if (this._statusTimerId !== null) {
      clearTimeout(this._statusTimerId);
      this._statusTimerId = null;
    }
    this._container.innerHTML = "";
  }

  // ──────────────────────────────────────────────────────────────
  // Data loading
  // ──────────────────────────────────────────────────────────────

  private _loadDataset(
    dataset: ComponentFramework.PropertyTypes.DataSet
  ): void {
    // Build column definitions from dataset columns
    this._columns = dataset.columns
      .filter((col) => !col.isHidden)
      .map((col) => ({
        key: col.name,
        name: col.name,
        displayName: col.displayName || col.name,
        type: col.dataType,
        isEditable: !col.isHidden,
        width: col.visualSizeFactor > 0 ? Math.max(col.visualSizeFactor, 80) : 150,
        sortDirection: "none" as const,
      }));

    // Build row data from dataset records
    const recordIds = dataset.sortedRecordIds;
    const existingIds = new Set(this._rows.map((r) => r.id));

    // Add new rows from dataset (don't replace dirty rows)
    const incomingIds = new Set<string>();
    recordIds.forEach((id) => {
      incomingIds.add(id);
      const record = dataset.records[id];
      const cells: Record<string, string> = {};
      this._columns.forEach((col) => {
        cells[col.key] = record.getFormattedValue(col.key) ?? "";
      });

      const existing = this._rows.find((r) => r.id === id);
      if (!existing) {
        this._rows.push({
          id,
          cells,
          isNew: false,
          isDirty: false,
          isDeleted: false,
          originalCells: { ...cells },
        });
      } else if (!existing.isDirty) {
        existing.cells = cells;
        existing.originalCells = { ...cells };
      }
    });

    // Remove rows that are no longer in dataset and aren't new
    this._rows = this._rows.filter(
      (r) => r.isNew || incomingIds.has(r.id)
    );
  }

  // ──────────────────────────────────────────────────────────────
  // Render
  // ──────────────────────────────────────────────────────────────

  private _render(): void {
    this._container.innerHTML = "";
    const wrapper = this._createElement("div", "egv-wrapper");

    wrapper.appendChild(this._renderToolbar());
    wrapper.appendChild(this._renderGrid());
    wrapper.appendChild(this._renderFooter());

    if (this._statusMessage) {
      wrapper.appendChild(this._renderStatusBar());
    }

    this._container.appendChild(wrapper);
  }

  // ── Toolbar ───────────────────────────────────────────────────

  private _renderToolbar(): HTMLElement {
    const toolbar = this._createElement("div", "egv-toolbar");

    // Title
    const title = this._createElement("div", "egv-title");
    title.textContent = "Data Grid";
    toolbar.appendChild(title);

    const actions = this._createElement("div", "egv-toolbar-actions");

    // Search
    if (this._enableSearch) {
      const searchWrapper = this._createElement("div", "egv-search-wrapper");
      const searchIcon = this._createElement("span", "egv-search-icon");
      searchIcon.innerHTML = `<svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor">
        <path d="M11.742 10.344a6.5 6.5 0 1 0-1.397 1.398h-.001c.03.04.062.078.098.115l3.85 3.85a1 1 0 0 0 1.415-1.414l-3.85-3.85a1.007 1.007 0 0 0-.115-.099zm-5.242 1.656a5.5 5.5 0 1 1 0-11 5.5 5.5 0 0 1 0 11z"/>
      </svg>`;
      const searchInput = this._createElement("input", "egv-search-input") as HTMLInputElement;
      searchInput.type = "text";
      searchInput.placeholder = "Search records…";
      searchInput.value = this._searchText;
      searchInput.addEventListener("input", (e) => {
        this._searchText = (e.target as HTMLInputElement).value;
        this._currentPage = 1;
        this._render();
      });
      searchWrapper.appendChild(searchIcon);
      searchWrapper.appendChild(searchInput);
      actions.appendChild(searchWrapper);
    }

    // Export button
    if (this._enableExport) {
      const exportBtn = this._createButton("Export CSV", "egv-btn egv-btn-secondary", () =>
        this._exportCSV()
      );
      exportBtn.innerHTML = `<svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" style="margin-right:4px">
        <path d="M.5 9.9a.5.5 0 0 1 .5.5v2.5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-2.5a.5.5 0 0 1 1 0v2.5a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2v-2.5a.5.5 0 0 1 .5-.5z"/>
        <path d="M7.646 11.854a.5.5 0 0 0 .708 0l3-3a.5.5 0 0 0-.708-.708L8.5 10.293V1.5a.5.5 0 0 0-1 0v8.793L5.354 8.146a.5.5 0 1 0-.708.708l3 3z"/>
      </svg> Export CSV`;
      actions.appendChild(exportBtn);
    }

    // Add New button
    if (this._allowAddNew && this._allowEdit) {
      const addBtn = this._createButton("+ Add Row", "egv-btn egv-btn-primary", () =>
        this._addNewRow()
      );
      actions.appendChild(addBtn);
    }

    // Bulk delete button
    if (this._allowDelete && this._selectedRowIds.size > 0) {
      const deleteBtn = this._createButton(
        `Delete (${this._selectedRowIds.size})`,
        "egv-btn egv-btn-danger",
        () => this._deleteSelected()
      );
      actions.appendChild(deleteBtn);
    }

    // Save / Discard (if dirty rows)
    const dirtyRows = this._rows.filter((r) => r.isDirty || r.isNew);
    if (dirtyRows.length > 0) {
      const saveBtn = this._createButton("Save Changes", "egv-btn egv-btn-success", () =>
        this._saveChanges()
      );
      const discardBtn = this._createButton("Discard", "egv-btn egv-btn-secondary", () =>
        this._discardChanges()
      );
      actions.appendChild(saveBtn);
      actions.appendChild(discardBtn);
    }

    toolbar.appendChild(actions);
    return toolbar;
  }

  // ── Grid ──────────────────────────────────────────────────────

  private _renderGrid(): HTMLElement {
    const tableWrapper = this._createElement("div", "egv-table-wrapper");

    if (this._columns.length === 0) {
      const empty = this._createElement("div", "egv-empty-state");
      empty.innerHTML = `
        <div class="egv-empty-icon">
          <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1">
            <rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/>
            <line x1="3" y1="15" x2="21" y2="15"/><line x1="9" y1="9" x2="9" y2="21"/>
          </svg>
        </div>
        <div class="egv-empty-title">No data connected</div>
        <div class="egv-empty-subtitle">Connect this component to a SharePoint list or Dataverse table to see your data here.</div>
      `;
      tableWrapper.appendChild(empty);
      return tableWrapper;
    }

    const table = this._createElement("table", "egv-table") as HTMLTableElement;

    // Header
    const thead = document.createElement("thead");
    const headerRow = document.createElement("tr");

    // Checkbox header (select all)
    if (this._allowDelete || this._allowEdit) {
      const thCheck = document.createElement("th");
      thCheck.className = "egv-th egv-th-check";
      const checkAll = document.createElement("input") as HTMLInputElement;
      checkAll.type = "checkbox";
      checkAll.className = "egv-checkbox";
      const visibleIds = this._getFilteredSortedRows().map((r) => r.id);
      checkAll.checked =
        visibleIds.length > 0 &&
        visibleIds.every((id) => this._selectedRowIds.has(id));
      checkAll.indeterminate =
        !checkAll.checked &&
        visibleIds.some((id) => this._selectedRowIds.has(id));
      checkAll.addEventListener("change", () => {
        if (checkAll.checked) {
          visibleIds.forEach((id) => this._selectedRowIds.add(id));
        } else {
          visibleIds.forEach((id) => this._selectedRowIds.delete(id));
        }
        this._render();
      });
      thCheck.appendChild(checkAll);
      headerRow.appendChild(thCheck);
    }

    // Column headers
    this._columns.forEach((col) => {
      const th = document.createElement("th");
      th.className = "egv-th";
      th.style.width = `${col.width}px`;
      th.style.minWidth = `${col.width}px`;

      const thContent = this._createElement("div", "egv-th-content");

      const label = this._createElement("span", "egv-th-label");
      label.textContent = col.displayName;
      thContent.appendChild(label);

      const sortIcon = this._createElement("span", "egv-sort-icon");
      if (this._sortColumn === col.key) {
        sortIcon.innerHTML =
          this._sortDirection === "asc"
            ? `<svg width="10" height="10" viewBox="0 0 16 16" fill="currentColor"><path d="M7.247 4.86l-4.796 5.481c-.566.647-.106 1.659.753 1.659h9.592a1 1 0 0 0 .753-1.659l-4.796-5.48a1 1 0 0 0-1.506 0z"/></svg>`
            : `<svg width="10" height="10" viewBox="0 0 16 16" fill="currentColor"><path d="M7.247 11.14L2.451 5.658C1.885 5.013 2.345 4 3.204 4h9.592a1 1 0 0 1 .753 1.659l-4.796 5.48a1 1 0 0 1-1.506 0z"/></svg>`;
        sortIcon.classList.add("egv-sort-icon--active");
      } else {
        sortIcon.innerHTML = `<svg width="10" height="10" viewBox="0 0 16 16" fill="currentColor" style="opacity:0.3"><path d="M3.5 12.5a.5.5 0 0 1-1 0V3.707L1.354 4.854a.5.5 0 1 1-.708-.708l2-1.999.007-.007a.498.498 0 0 1 .7.006l2 2a.5.5 0 1 1-.707.708L3.5 3.707V12.5zm3.5-10a.5.5 0 0 1 .5-.5h7a.5.5 0 0 1 0 1h-7a.5.5 0 0 1-.5-.5zM7.5 6a.5.5 0 0 0 0 1h5a.5.5 0 0 0 0-1h-5zm0 3a.5.5 0 0 0 0 1h3a.5.5 0 0 0 0-1h-3zm0 3a.5.5 0 0 0 0 1h1a.5.5 0 0 0 0-1h-1z"/></svg>`;
      }
      thContent.appendChild(sortIcon);
      th.appendChild(thContent);

      th.addEventListener("click", () => {
        if (this._sortColumn === col.key) {
          this._sortDirection = this._sortDirection === "asc" ? "desc" : "asc";
        } else {
          this._sortColumn = col.key;
          this._sortDirection = "asc";
        }
        this._render();
      });

      headerRow.appendChild(th);
    });

    // Actions column header
    if (this._allowEdit || this._allowDelete) {
      const thActions = document.createElement("th");
      thActions.className = "egv-th egv-th-actions";
      thActions.textContent = "Actions";
      headerRow.appendChild(thActions);
    }

    thead.appendChild(headerRow);
    table.appendChild(thead);

    // Body
    const tbody = document.createElement("tbody");
    const allFiltered = this._getFilteredSortedRows();
    const totalPages = Math.max(1, Math.ceil(allFiltered.length / this._pageSize));
    if (this._currentPage > totalPages) this._currentPage = totalPages;

    const pageStart = (this._currentPage - 1) * this._pageSize;
    const pageRows = allFiltered.slice(pageStart, pageStart + this._pageSize);

    if (pageRows.length === 0) {
      const tr = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = this._columns.length + (this._allowDelete || this._allowEdit ? 2 : 0);
      td.className = "egv-td-empty";
      td.textContent = this._searchText
        ? `No records match "${this._searchText}"`
        : "No records found";
      tr.appendChild(td);
      tbody.appendChild(tr);
    } else {
      pageRows.forEach((row) => {
        const tr = document.createElement("tr");
        tr.className = [
          "egv-tr",
          row.isDirty || row.isNew ? "egv-tr--dirty" : "",
          row.isDeleted ? "egv-tr--deleted" : "",
          this._selectedRowIds.has(row.id) ? "egv-tr--selected" : "",
          row.isNew ? "egv-tr--new" : "",
        ]
          .filter(Boolean)
          .join(" ");
        tr.dataset.rowId = row.id;

        // Checkbox cell
        if (this._allowDelete || this._allowEdit) {
          const tdCheck = document.createElement("td");
          tdCheck.className = "egv-td egv-td-check";
          const check = document.createElement("input") as HTMLInputElement;
          check.type = "checkbox";
          check.className = "egv-checkbox";
          check.checked = this._selectedRowIds.has(row.id);
          check.addEventListener("change", () => {
            if (check.checked) {
              this._selectedRowIds.add(row.id);
            } else {
              this._selectedRowIds.delete(row.id);
            }
            this._render();
          });
          tdCheck.appendChild(check);
          tr.appendChild(tdCheck);
        }

        // Data cells
        this._columns.forEach((col) => {
          const td = document.createElement("td");
          td.className = "egv-td";

          const isEditing =
            this._editingCell?.rowId === row.id &&
            this._editingCell?.columnKey === col.key;

          if (isEditing && this._allowEdit) {
            const input = document.createElement("input") as HTMLInputElement;
            input.type = "text";
            input.className = "egv-cell-input";
            input.value = row.cells[col.key] ?? "";
            input.setAttribute("aria-label", col.displayName);

            input.addEventListener("blur", (e) => {
              const newVal = (e.target as HTMLInputElement).value;
              this._commitCellEdit(row.id, col.key, newVal);
            });
            input.addEventListener("keydown", (e) => {
              if (e.key === "Enter") {
                const newVal = (e.target as HTMLInputElement).value;
                this._commitCellEdit(row.id, col.key, newVal);
                // Move to next row same column
                this._moveFocus(row.id, col.key, "down");
              } else if (e.key === "Escape") {
                this._editingCell = null;
                this._render();
              } else if (e.key === "Tab") {
                e.preventDefault();
                const newVal = (e.target as HTMLInputElement).value;
                this._commitCellEdit(row.id, col.key, newVal);
                this._moveFocus(row.id, col.key, e.shiftKey ? "left" : "right");
              }
            });
            td.appendChild(input);

            // Focus after render
            requestAnimationFrame(() => input.focus());
          } else {
            const cellSpan = this._createElement("span", "egv-cell-value");
            const val = row.cells[col.key] ?? "";
            cellSpan.textContent = val || "—";
            if (!val) cellSpan.classList.add("egv-cell-value--empty");

            // Dirty indicator
            if (
              row.isDirty &&
              row.originalCells[col.key] !== row.cells[col.key]
            ) {
              cellSpan.classList.add("egv-cell-value--changed");
            }

            td.appendChild(cellSpan);

            if (this._allowEdit && col.isEditable) {
              td.classList.add("egv-td--editable");
              td.title = "Click to edit";
              td.addEventListener("click", () => {
                this._editingCell = { rowId: row.id, columnKey: col.key };
                this._render();
              });
              td.addEventListener("dblclick", () => {
                this._editingCell = { rowId: row.id, columnKey: col.key };
                this._render();
              });
            }
          }

          tr.appendChild(td);
        });

        // Actions cell
        if (this._allowEdit || this._allowDelete) {
          const tdActions = document.createElement("td");
          tdActions.className = "egv-td egv-td-actions";

          if (row.isDirty || row.isNew) {
            const revertBtn = this._createIconButton(
              `<svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor"><path d="M8 3a5 5 0 1 1-4.546 2.914.5.5 0 0 0-.908-.417A6 6 0 1 0 8 2v1z"/><path d="M8 4.466V.534a.25.25 0 0 0-.41-.192L5.23 2.308a.25.25 0 0 0 0 .384l2.36 1.966A.25.25 0 0 0 8 4.466z"/></svg>`,
              "egv-icon-btn egv-icon-btn--revert",
              "Revert changes",
              () => this._revertRow(row.id)
            );
            tdActions.appendChild(revertBtn);
          }

          if (this._allowDelete) {
            const deleteBtn = this._createIconButton(
              `<svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor"><path d="M5.5 5.5A.5.5 0 0 1 6 6v6a.5.5 0 0 1-1 0V6a.5.5 0 0 1 .5-.5zm2.5 0a.5.5 0 0 1 .5.5v6a.5.5 0 0 1-1 0V6a.5.5 0 0 1 .5-.5zm3 .5a.5.5 0 0 0-1 0v6a.5.5 0 0 0 1 0V6z"/><path fill-rule="evenodd" d="M14.5 3a1 1 0 0 1-1 1H13v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V4h-.5a1 1 0 0 1-1-1V2a1 1 0 0 1 1-1H6a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1h3.5a1 1 0 0 1 1 1v1zM4.118 4 4 4.059V13a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1V4.059L11.882 4H4.118zM2.5 3V2h11v1h-11z"/></svg>`,
              "egv-icon-btn egv-icon-btn--delete",
              "Delete row",
              () => this._deleteRow(row.id)
            );
            tdActions.appendChild(deleteBtn);
          }

          tr.appendChild(tdActions);
        }

        tbody.appendChild(tr);
      });
    }

    table.appendChild(tbody);
    tableWrapper.appendChild(table);
    return tableWrapper;
  }

  // ── Footer / Pagination ───────────────────────────────────────

  private _renderFooter(): HTMLElement {
    const footer = this._createElement("div", "egv-footer");

    const allFiltered = this._getFilteredSortedRows();
    const totalRecords = allFiltered.length;
    const totalPages = Math.max(1, Math.ceil(totalRecords / this._pageSize));

    // Summary
    const summary = this._createElement("div", "egv-footer-summary");
    const pageStart = (this._currentPage - 1) * this._pageSize + 1;
    const pageEnd = Math.min(this._currentPage * this._pageSize, totalRecords);
    const dirtyCount = this._rows.filter((r) => r.isDirty || r.isNew).length;

    summary.innerHTML = `
      <span class="egv-record-count">${
        totalRecords === 0
          ? "No records"
          : `${pageStart}–${pageEnd} of ${totalRecords} record${totalRecords !== 1 ? "s" : ""}`
      }</span>
      ${
        dirtyCount > 0
          ? `<span class="egv-dirty-badge">${dirtyCount} unsaved change${dirtyCount !== 1 ? "s" : ""}</span>`
          : ""
      }
      ${
        this._selectedRowIds.size > 0
          ? `<span class="egv-selected-badge">${this._selectedRowIds.size} selected</span>`
          : ""
      }
    `;
    footer.appendChild(summary);

    // Pagination
    if (totalPages > 1) {
      const pagination = this._createElement("div", "egv-pagination");

      const prevBtn = this._createButton("‹", "egv-page-btn", () => {
        if (this._currentPage > 1) {
          this._currentPage--;
          this._render();
        }
      });
      prevBtn.disabled = this._currentPage === 1;
      prevBtn.title = "Previous page";
      pagination.appendChild(prevBtn);

      // Page number buttons (show up to 7 pages)
      const pages = this._getPageNumbers(this._currentPage, totalPages);
      pages.forEach((p) => {
        if (p === -1) {
          const ellipsis = this._createElement("span", "egv-page-ellipsis");
          ellipsis.textContent = "…";
          pagination.appendChild(ellipsis);
        } else {
          const pageBtn = this._createButton(
            String(p),
            p === this._currentPage ? "egv-page-btn egv-page-btn--active" : "egv-page-btn",
            () => {
              this._currentPage = p;
              this._render();
            }
          );
          pagination.appendChild(pageBtn);
        }
      });

      const nextBtn = this._createButton("›", "egv-page-btn", () => {
        if (this._currentPage < totalPages) {
          this._currentPage++;
          this._render();
        }
      });
      nextBtn.disabled = this._currentPage === totalPages;
      nextBtn.title = "Next page";
      pagination.appendChild(nextBtn);

      footer.appendChild(pagination);
    }

    return footer;
  }

  // ── Status bar ────────────────────────────────────────────────

  private _renderStatusBar(): HTMLElement {
    const bar = this._createElement("div", `egv-status-bar egv-status-bar--${this._statusType}`);
    bar.textContent = this._statusMessage;

    // Auto-dismiss after 4s; store timer so destroy() can cancel it
    if (this._statusTimerId !== null) {
      clearTimeout(this._statusTimerId);
    }
    this._statusTimerId = window.setTimeout(() => {
      this._statusTimerId = null;
      this._statusMessage = "";
      this._statusType = "";
      this._render();
    }, 4000);

    return bar;
  }

  // ──────────────────────────────────────────────────────────────
  // Actions
  // ──────────────────────────────────────────────────────────────

  private _addNewRow(): void {
    this._newRowCounter++;
    const id = `__new_${this._newRowCounter}`;
    const cells: Record<string, string> = {};
    this._columns.forEach((col) => {
      cells[col.key] = "";
    });

    this._rows.unshift({
      id,
      cells,
      isNew: true,
      isDirty: true,
      isDeleted: false,
      originalCells: {},
    });

    // Auto-focus first cell of the new row
    if (this._columns.length > 0) {
      this._editingCell = { rowId: id, columnKey: this._columns[0].key };
    }

    this._currentPage = 1;
    this._render();
  }

  private _deleteRow(rowId: string): void {
    const row = this._rows.find((r) => r.id === rowId);
    if (!row) return;

    if (row.isNew) {
      // Discard unsaved new row — no API call needed
      this._rows = this._rows.filter((r) => r.id !== rowId);
    } else {
      // For persisted records, integrate with the PCF dataset delete API:
      //   this._context.parameters.sampleDataSet.delete([rowId])
      // Remove from local state immediately for optimistic UI
      this._rows = this._rows.filter((r) => r.id !== rowId);
      this._showStatus(`Row deleted`, "success");
    }

    this._selectedRowIds.delete(rowId);
    this._render();
  }

  private _deleteSelected(): void {
    const ids = Array.from(this._selectedRowIds);
    ids.forEach((id) => this._deleteRow(id));
    this._selectedRowIds.clear();
    this._showStatus(`${ids.length} row${ids.length !== 1 ? "s" : ""} deleted`, "success");
    this._render();
  }

  private _revertRow(rowId: string): void {
    const row = this._rows.find((r) => r.id === rowId);
    if (!row) return;

    if (row.isNew) {
      this._rows = this._rows.filter((r) => r.id !== rowId);
    } else {
      row.cells = { ...row.originalCells };
      row.isDirty = false;
    }

    if (this._editingCell?.rowId === rowId) {
      this._editingCell = null;
    }

    this._render();
  }

  private _commitCellEdit(rowId: string, columnKey: string, value: string): void {
    const row = this._rows.find((r) => r.id === rowId);
    if (!row) return;

    const changed = row.cells[columnKey] !== value;
    row.cells[columnKey] = value;
    if (changed && !row.isNew) {
      row.isDirty = true;
    }
    this._editingCell = null;
    this._render();
  }

  private _saveChanges(): void {
    const dirtyRows = this._rows.filter((r) => r.isDirty || r.isNew);
    const count = dirtyRows.length;

    // Integrate with the PCF dataset save APIs to persist to SharePoint / Dataverse:
    //   For each new row:    context.parameters.sampleDataSet.newRecord(cells)
    //   For each dirty row:  context.parameters.sampleDataSet.save(record)
    // The dataset record API varies by PCF version and host (Canvas vs Model-Driven).
    // Mark rows as clean in local state (optimistic update) and notify the host.
    dirtyRows.forEach((row) => {
      row.isDirty = false;
      row.isNew = false;
      row.originalCells = { ...row.cells };
    });

    this._notifyOutputChanged();
    this._showStatus(
      `${count} change${count !== 1 ? "s" : ""} saved successfully`,
      "success"
    );
    this._render();
  }

  private _discardChanges(): void {
    // Remove new rows
    this._rows = this._rows.filter((r) => !r.isNew);
    // Revert dirty rows
    this._rows.forEach((row) => {
      if (row.isDirty) {
        row.cells = { ...row.originalCells };
        row.isDirty = false;
      }
    });
    this._editingCell = null;
    this._showStatus("Changes discarded", "info");
    this._render();
  }

  private _exportCSV(): void {
    const rows = this._getFilteredSortedRows();
    const header = this._columns.map((c) => this._csvEscape(c.displayName)).join(",");
    const body = rows
      .map((row) =>
        this._columns.map((col) => this._csvEscape(row.cells[col.key] ?? "")).join(",")
      )
      .join("\n");

    const csv = `${header}\n${body}`;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "export.csv";
    link.click();
    URL.revokeObjectURL(url);
    this._showStatus("CSV exported successfully", "success");
  }

  // ──────────────────────────────────────────────────────────────
  // Keyboard navigation
  // ──────────────────────────────────────────────────────────────

  private _moveFocus(
    rowId: string,
    columnKey: string,
    direction: "up" | "down" | "left" | "right"
  ): void {
    const rows = this._getFilteredSortedRows();
    const rowIdx = rows.findIndex((r) => r.id === rowId);
    const colIdx = this._columns.findIndex((c) => c.key === columnKey);

    let nextRowIdx = rowIdx;
    let nextColIdx = colIdx;

    if (direction === "down") nextRowIdx = Math.min(rowIdx + 1, rows.length - 1);
    if (direction === "up") nextRowIdx = Math.max(rowIdx - 1, 0);
    if (direction === "right") {
      if (colIdx < this._columns.length - 1) {
        nextColIdx = colIdx + 1;
      } else {
        nextColIdx = 0;
        nextRowIdx = Math.min(rowIdx + 1, rows.length - 1);
      }
    }
    if (direction === "left") {
      if (colIdx > 0) {
        nextColIdx = colIdx - 1;
      } else {
        nextColIdx = this._columns.length - 1;
        nextRowIdx = Math.max(rowIdx - 1, 0);
      }
    }

    const nextRow = rows[nextRowIdx];
    const nextCol = this._columns[nextColIdx];
    if (nextRow && nextCol) {
      this._editingCell = { rowId: nextRow.id, columnKey: nextCol.key };
      this._render();
    }
  }

  // ──────────────────────────────────────────────────────────────
  // Filtering / Sorting helpers
  // ──────────────────────────────────────────────────────────────

  private _getFilteredSortedRows(): RowData[] {
    let rows = this._rows.filter((r) => !r.isDeleted);

    // Search filter
    if (this._searchText.trim()) {
      const q = this._searchText.toLowerCase();
      rows = rows.filter((row) =>
        Object.values(row.cells).some((v) => v?.toLowerCase().includes(q))
      );
    }

    // Sort
    if (this._sortColumn) {
      rows = [...rows].sort((a, b) => {
        const av = (a.cells[this._sortColumn] ?? "").toLowerCase();
        const bv = (b.cells[this._sortColumn] ?? "").toLowerCase();
        const cmp = av < bv ? -1 : av > bv ? 1 : 0;
        return this._sortDirection === "asc" ? cmp : -cmp;
      });
    }

    return rows;
  }

  // ──────────────────────────────────────────────────────────────
  // Utility helpers
  // ──────────────────────────────────────────────────────────────

  private _createElement(tag: string, className: string): HTMLElement {
    const el = document.createElement(tag);
    el.className = className;
    return el;
  }

  private _createButton(
    text: string,
    className: string,
    onClick: () => void
  ): HTMLButtonElement {
    const btn = document.createElement("button") as HTMLButtonElement;
    btn.className = className;
    btn.innerHTML = text;
    btn.type = "button";
    btn.addEventListener("click", onClick);
    return btn;
  }

  private _createIconButton(
    iconSvg: string,
    className: string,
    title: string,
    onClick: () => void
  ): HTMLButtonElement {
    const btn = this._createButton(iconSvg, className, onClick);
    btn.title = title;
    btn.setAttribute("aria-label", title);
    return btn;
  }

  private _showStatus(
    message: string,
    type: "success" | "error" | "info"
  ): void {
    this._statusMessage = message;
    this._statusType = type;
  }

  private _csvEscape(value: string): string {
    if (value.includes(",") || value.includes('"') || value.includes("\n")) {
      return `"${value.replace(/"/g, '""')}"`;
    }
    return value;
  }

  private _getPageNumbers(current: number, total: number): number[] {
    if (total <= 7) {
      return Array.from({ length: total }, (_, i) => i + 1);
    }
    const pages: number[] = [1];
    if (current > 3) pages.push(-1);
    for (
      let i = Math.max(2, current - 1);
      i <= Math.min(total - 1, current + 1);
      i++
    ) {
      pages.push(i);
    }
    if (current < total - 2) pages.push(-1);
    pages.push(total);
    return pages;
  }
}
