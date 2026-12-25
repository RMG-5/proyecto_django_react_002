import { Table, type TableProps } from "antd";

export function ResponsiveTable<T extends object>(props: TableProps<T>) {
  return (
    <Table<T>
      {...props}
      size={props.size ?? "middle"}
      scroll={{ x: true, ...props.scroll }}
    />
  );
}