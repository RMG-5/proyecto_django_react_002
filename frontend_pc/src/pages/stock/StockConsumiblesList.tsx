import { useState } from "react";
import { useTable } from "@refinedev/antd";
import {
  Table,
  Button,
  Space,
  Tag,
  Input,
  Typography,
  Card,
  Switch,
  App,
} from "antd";
import {
  PlusSquareOutlined,
  FileExcelOutlined,
  SearchOutlined,
  WarningOutlined,
  CheckCircleOutlined,
} from "@ant-design/icons";
import api from "../../api/axios";
import { ResponsiveTable } from "../../components/ResponsiveTable";
import { useTablePagination } from "../../hooks/useTablePagination";
import { formatearMoneda, formatearFecha } from "../../utils/formatters";
import { ModalEntradaCompra } from "./components/ModalEntradaCompra";
import type { Insumo } from "../../types/models";

const { Title, Text } = Typography;

export function StockConsumiblesList() {
  const { message } = App.useApp();
  const paginationConfig = useTablePagination(10);

  const { tableProps } = useTable<Insumo>({
    resource: "oficina/insumos",
    pagination: { mode: "off" },
    syncWithLocation: false,
  });

  const [busqueda, setBusqueda] = useState("");
  const [mostrarAgotados, setMostrarAgotados] = useState(false);
  const [descargandoExcel, setDescargandoExcel] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [insumoSeleccionado, setInsumoSeleccionado] = useState<Insumo | null>(
    null,
  );

  const todosConsumibles = (tableProps.dataSource || []).filter(
    (i) => i.tipo_control === "CANTIDAD" && i.activo,
  );

  const consumiblesVisibles = todosConsumibles.filter((item) => {
    const tieneStock = mostrarAgotados ? true : item.stock_actual > 0;
    const coincideTexto = item.nombre
      .toLowerCase()
      .includes(busqueda.toLowerCase());
    return tieneStock && coincideTexto;
  });

  const abrirModal = (insumo?: Insumo) => {
    setInsumoSeleccionado(insumo || null);
    setModalOpen(true);
  };

  const exportarExcel = async () => {
    setDescargandoExcel(true);
    try {
      const response = await api.get(
        "/oficina/reportes/excel?tipo=inventario",
        {
          responseType: "blob",
        },
      );
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute(
        "download",
        `Inventario_Global_${new Date().toISOString().slice(0, 10)}.xlsx`,
      );
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch {
      message.error("No se pudo generar el archivo Excel");
    } finally {
      setDescargandoExcel(false);
    }
  };

  return (
    <Card>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 16,
          flexWrap: "wrap",
          gap: 12,
        }}
      >
        <Title level={4} style={{ margin: 0 }}>
          Stock Disponible de Insumos (No Seriados)
        </Title>

        <Space wrap>
          <Input
            placeholder="Buscar insumo..."
            prefix={<SearchOutlined />}
            allowClear
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            style={{ width: 220 }}
          />
          <Space>
            <Switch checked={mostrarAgotados} onChange={setMostrarAgotados} />
            <Text type="secondary" style={{ fontSize: 13 }}>
              Incluir agotados (0)
            </Text>
          </Space>
          <Button
            color="green"
            variant="outlined"
            icon={<FileExcelOutlined />}
            onClick={exportarExcel}
            loading={descargandoExcel}
          >
            Exportar Inventario
          </Button>
          <Button
            type="primary"
            icon={<PlusSquareOutlined />}
            onClick={() => abrirModal()}
          >
            Registrar Compra / Entrada
          </Button>
        </Space>
      </div>

      <ResponsiveTable
        loading={tableProps.loading}
        dataSource={consumiblesVisibles}
        rowKey="id"
        pagination={paginationConfig}
      >
        <Table.Column dataIndex="id" title="ID" width={80} />
        <Table.Column
          dataIndex="nombre"
          title="Insumo / Herramienta"
          width={500}
          minWidth={300}
          render={(val, record: Insumo) => (
            <div>
              <strong>{val}</strong>
              {record.descripcion && (
                <div style={{ fontSize: 12, color: "#8c8c8c" }}>
                  {record.descripcion}
                </div>
              )}
            </div>
          )}
        />
        <Table.Column
          dataIndex="categoria"
          title="Categoría"
          width={250}
          minWidth={150}
          align="center"
          render={(cat) => <Tag color="cyan">{cat}</Tag>}
        />
        <Table.Column
          dataIndex="stock_actual"
          title="Disponible en Almacén"
          width={250}
          minWidth={150}
          align="center"
          render={(stock: number, record: Insumo) => {
            const bajo = stock <= record.stock_minimo;
            return (
              <Tag
                color={bajo ? "error" : "success"}
                icon={bajo ? <WarningOutlined /> : <CheckCircleOutlined />}
                style={{ fontWeight: "bold", fontSize: 13 }}
              >
                {stock} Unidades
              </Tag>
            );
          }}
        />
        <Table.Column
          dataIndex="precio_ultima_compra"
          title="Costo Unitario"
          width={200}
          minWidth={130}
          align="center"
          render={(precioCompra, record: Insumo) => {
            const tieneCompra =
              precioCompra !== null &&
              precioCompra !== undefined &&
              Number(precioCompra) > 0;
            const montoMostrar = tieneCompra
              ? precioCompra
              : record.precio_referencia;

            return (
              <div>
                <div>{formatearMoneda(montoMostrar)}</div>
                <Text type="secondary" style={{ fontSize: 11 }}>
                  {tieneCompra ? "Última compra" : "Ref. catálogo"}
                </Text>
              </div>
            );
          }}
        />
        <Table.Column
          dataIndex="fecha_ultima_compra"
          title="Última Compra"
          width={180}
          minWidth={130}
          align="center"
          render={(fecha: string | null | undefined) =>
            fecha ? (
              formatearFecha(fecha)
            ) : (
              <Text type="secondary" style={{ fontSize: 12 }}>
                Sin registro
              </Text>
            )
          }
        />
        <Table.Column
          title="Acciones"
          width={200}
          minWidth={150}
          align="center"
          render={(_, record: Insumo) => (
            <Button
              size="small"
              type="primary"
              ghost
              icon={<PlusSquareOutlined />}
              title="Agregar stock al insumo"
              onClick={() => abrirModal(record)}
            >
              Agregar Stock
            </Button>
          )}
        />
      </ResponsiveTable>

      <ModalEntradaCompra
        open={modalOpen}
        consumibles={todosConsumibles}
        insumoPreseleccionado={insumoSeleccionado}
        onClose={() => setModalOpen(false)}
      />
    </Card>
  );
}
