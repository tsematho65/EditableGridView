/**
 * ComponentFramework namespace declarations for PCF component compilation.
 * Provides the subset of types used by the EditableGridView control.
 */


declare namespace ComponentFramework {
  interface StandardControl<TInputs, TOutputs> {
    init(
      context: Context<TInputs>,
      notifyOutputChanged: () => void,
      state: Dictionary,
      container: HTMLDivElement
    ): void;
    updateView(context: Context<TInputs>): void;
    getOutputs(): TOutputs;
    destroy(): void;
  }

  interface Context<TInputs> {
    parameters: TInputs;
    mode: {
      allocatedHeight: number;
      allocatedWidth: number;
      isControlDisabled: boolean;
    };
    utils: { getEntityMetadata(entityName: string, attributes?: string[]): Promise<any> };
    webAPI: WebApi;
    navigation: Navigation;
    factory: Factory;
    formatting: Formatting;
    resources: Resources;
    userSettings: UserSettings;
    client: Client;
    device: Device;
  }

  interface Dictionary {
    [key: string]: any;
  }

  namespace PropertyTypes {
    interface Property {
      error: boolean;
      errorMessage: string;
      security?: { editable: boolean; readable: boolean };
      formatted?: string;
      type: string;
    }
    interface StringProperty extends Property { raw: string | null; }
    interface NumberProperty extends Property { raw: number | null; }
    interface WholeNumberProperty extends Property { raw: number | null; }
    interface TwoOptionsProperty extends Property {
      raw: boolean | null;
      options: { Label: string; Value: number }[];
    }
    interface DateTimeProperty extends Property { raw: Date | null; }
    interface LookupProperty extends Property { raw: EntityReference[] | null; }

    interface DataSet {
      addColumn(name: string, entityAlias?: string): void;
      columns: DataSetColumn[];
      error: boolean;
      errorMessage: string;
      filtering: Filtering;
      linking: Linking;
      loading: boolean;
      paging: Paging;
      records: { [id: string]: DataSetRecord };
      sortedRecordIds: string[];
      sorting: SortStatus[];
      clearSelectedRecordIds(): void;
      delete(ids: string[]): Promise<void>;
      getSelectedRecordIds(): string[];
      getTitle(): string;
      getViewId(): string;
      openDatasetItem(entityReference: EntityReference): void;
      refresh(): void;
      setSelectedRecordIds(ids: string[]): void;
    }

    interface DataSetColumn {
      alias: string;
      dataType: string;
      displayName: string;
      isHidden: boolean;
      isPrimary: boolean;
      name: string;
      order: number;
      visualSizeFactor: number;
    }

    interface DataSetRecord {
      getColumnInfo(columnName: string): ColumnInfo;
      getFormattedValue(columnName: string): string;
      getNamedReference(): EntityReference;
      getRecordId(): string;
      getValue(columnName: string): string | number | boolean | Date | EntityReference[] | null;
      isValid: boolean;
    }

    interface ColumnInfo {
      error: boolean;
      errorMessage: string;
      isLoading: boolean;
      security?: { editable: boolean; readable: boolean };
    }

    interface Filtering {
      clearFilter(): void;
      getFilter(): FilterExpression;
      setFilter(expression: FilterExpression): void;
    }
    interface FilterExpression {
      conditions: ConditionExpression[];
      filterOperator: FilterOperator;
      filters?: FilterExpression[];
    }
    interface ConditionExpression {
      attributeName: string;
      conditionOperator: ConditionOperator;
      value?: string | number | boolean | Date;
      entityAliasName?: string;
    }
    type FilterOperator = 0 | 1;
    type ConditionOperator = number;

    interface Linking {
      getLinkedEntities(): LinkedEntityExposedExpression[];
      addLinkedEntity(expression: LinkEntityExposedExpression): void;
    }
    interface LinkedEntityExposedExpression {
      name: string; from: string; to: string; linkType: string; alias: string;
    }
    interface LinkEntityExposedExpression extends LinkedEntityExposedExpression {
      columns: string[];
      filters?: FilterExpression;
    }

    interface Paging {
      pageSize: number; totalResultCount: number;
      hasNextPage: boolean; hasPreviousPage: boolean;
      loadNextPage(): void; loadPreviousPage(): void;
      reset(): void; setPageSize(pageSize: number): void;
      loadExactPage?(pageNumber: number): void;
    }

    interface SortStatus { name: string; sortDirection: 0 | 1; }
  }

  interface EntityReference {
    etn?: string;
    id: { guid: string };
    name?: string;
    appUrl?: string;
  }

  interface WebApi {
    createRecord(entityType: string, data: any): Promise<EntityReference>;
    deleteRecord(entityType: string, id: string): Promise<EntityReference>;
    retrieveMultipleRecords(entityType: string, options?: string, maxPageSize?: number): Promise<{ entities: any[]; nextLink?: string }>;
    retrieveRecord(entityType: string, id: string, options?: string): Promise<any>;
    updateRecord(entityType: string, id: string, data: any): Promise<EntityReference>;
  }

  interface Navigation {
    navigateTo(input: any, options?: any): Promise<any>;
    openAlertDialog(alertStrings: { text: string; title?: string }, options?: any): Promise<void>;
    openConfirmDialog(confirmStrings: any, options?: any): Promise<{ confirmed: boolean }>;
    openErrorDialog(options: any): Promise<void>;
    openFile(file: any, options?: any): Promise<void>;
    openUrl(url: string, options?: any): void;
    openWebResource(name: string, options?: any, data?: string): void;
  }

  interface Factory {
    createElement<T extends HTMLElement>(tag: string): T;
    createComponent(name: string): Promise<any>;
    getPopupService(): PopupService;
  }
  interface PopupService {
    createPopup(props: any): void;
    openPopup(name: string): void;
    closePopup(name: string): void;
    deletePopup(name: string): void;
    setPopupsId(id: string): void;
  }

  interface Formatting {
    formatCurrency(value: number, precision?: number, symbol?: string): string;
    formatDecimal(value: number, digits?: number): string;
    formatInteger(value: number): string;
    formatDateShort(value: Date, showTime?: boolean): string;
    formatDateLong(value: Date): string;
    formatTime(value: Date, behavior: number): string;
  }

  interface Resources {
    getResource(id: string, success: (data: string) => void, failure: () => void): void;
    getString(id: string): string;
  }

  interface UserSettings {
    dateFormattingInfo: any;
    isRTL: boolean;
    languageId: number;
    numberFormattingInfo: any;
    securityRoles: string[];
    userId: string;
    userName: string;
    timeZoneUtcOffsetMinutes: number;
  }

  interface Client {
    disableScroll: boolean;
    getClient(): string;
    getClientState(): string;
    getFormFactor(): number;
    isOffline(): boolean;
    isNetworkAvailable(): boolean;
  }

  interface Device {
    captureAudio(): Promise<any>;
    captureImage(options?: any): Promise<any>;
    captureVideo(): Promise<any>;
    getBarcodeValue(): Promise<string>;
    getCurrentPosition(): Promise<any>;
    pickFile(options?: any): Promise<any[]>;
  }
}
