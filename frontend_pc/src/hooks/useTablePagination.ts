import { useState } from "react";
import type { TablePaginationConfig } from "antd";

export function useTablePagination(defaultSize = 10): TablePaginationConfig {
  const [pageSize, setPageSize] = useState(defaultSize);

  return {
    pageSize,
    showSizeChanger: true,
    pageSizeOptions: ["10", "15", "25", "50"],
    showTotal: (total, range) => `${range[0]}-${range[1]} de ${total} registros`,
    onShowSizeChange: (_, size) => setPageSize(size),
  };
}
