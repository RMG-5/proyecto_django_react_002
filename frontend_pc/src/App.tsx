import { Authenticated, Refine } from "@refinedev/core";
import {
  ThemedLayout,
  ThemedTitle,
  useNotificationProvider,
  ErrorComponent,
} from "@refinedev/antd";
import routerProvider, {
  CatchAllNavigate,
  NavigateToResource,
} from "@refinedev/react-router";
import { BrowserRouter, Outlet, Route, Routes } from "react-router";
import { App as AntdApp, ConfigProvider } from "antd";
import esES from "antd/locale/es_ES";
import {
  ToolOutlined,
  AppstoreOutlined,
  BarcodeOutlined,
  SwapOutlined,
  TeamOutlined,
  DollarOutlined,
  HistoryOutlined,
} from "@ant-design/icons";

import "@refinedev/antd/dist/reset.css";

import { authProvider } from "./providers/authProvider";
import { dataProvider } from "./providers/dataProvider";
import { Login } from "./pages/Login";

// Placeholder temporal mientras construimos cada módulo
const ModuloEnConstruccion = ({ titulo }: { titulo: string }) => (
  <div style={{ padding: 24, background: "#fff", borderRadius: 8 }}>
    <h2>{titulo}</h2>
    <p>Módulo listo para conectar.</p>
  </div>
);

export default function App() {
  return (
    <BrowserRouter>
      <ConfigProvider locale={esES}>
        <AntdApp>
          <Refine
            dataProvider={dataProvider}
            authProvider={authProvider}
            routerProvider={routerProvider}
            notificationProvider={useNotificationProvider}
            resources={[
              {
                name: "oficina/insumos",
                list: "/insumos",
                meta: { label: "Catálogo de Insumos", icon: <ToolOutlined /> },
              },
              {
                name: "oficina/kits",
                list: "/kits",
                meta: { label: "Constructor de Kits", icon: <AppstoreOutlined /> },
              },
              {
                name: "oficina/items-unicos",
                list: "/series",
                meta: { label: "Activos y Series", icon: <BarcodeOutlined /> },
              },
              {
                name: "oficina/ordenes",
                list: "/ordenes",
                meta: { label: "Órdenes y Solicitudes", icon: <SwapOutlined /> },
              },
              {
                name: "oficina/usuarios",
                list: "/usuarios",
                meta: { label: "Personal y Roles", icon: <TeamOutlined /> },
              },
              {
                name: "oficina/adeudos",
                list: "/adeudos",
                meta: { label: "Control de Adeudos", icon: <DollarOutlined /> },
              },
              {
                name: "oficina/historial",
                list: "/historial",
                meta: { label: "Bitácora de Auditoría", icon: <HistoryOutlined /> },
              },
            ]}
            options={{
              syncWithLocation: true,
              warnWhenUnsavedChanges: true,
            }}
          >
            <Routes>
              {/* Rutas protegidas dentro del Layout Administrativo */}
              <Route
                element={
                  <Authenticated
                    key="authenticated-routes"
                    fallback={<CatchAllNavigate to="/login" />}
                  >
                    <ThemedLayout
                      Title={({ collapsed }) => (
                        <ThemedTitle
                          collapsed={collapsed}
                          text="Control Herramienta"
                          icon={<ToolOutlined />}
                        />
                      )}
                    >
                      <Outlet />
                    </ThemedLayout>
                  </Authenticated>
                }
              >
                <Route index element={<NavigateToResource resource="oficina/insumos" />} />
                <Route path="/insumos" element={<ModuloEnConstruccion titulo="Catálogo de Insumos" />} />
                <Route path="/kits" element={<ModuloEnConstruccion titulo="Constructor de Kits" />} />
                <Route path="/series" element={<ModuloEnConstruccion titulo="Activos y Series" />} />
                <Route path="/ordenes" element={<ModuloEnConstruccion titulo="Órdenes y Solicitudes" />} />
                <Route path="/usuarios" element={<ModuloEnConstruccion titulo="Personal y Roles" />} />
                <Route path="/adeudos" element={<ModuloEnConstruccion titulo="Control de Adeudos" />} />
                <Route path="/historial" element={<ModuloEnConstruccion titulo="Bitácora de Auditoría" />} />
                <Route path="*" element={<ErrorComponent />} />
              </Route>

              {/* Ruta pública de Login */}
              <Route
                element={
                  <Authenticated key="auth-pages" fallback={<Outlet />}>
                    <NavigateToResource />
                  </Authenticated>
                }
              >
                <Route path="/login" element={<Login />} />
              </Route>
            </Routes>
          </Refine>
        </AntdApp>
      </ConfigProvider>
    </BrowserRouter>
  );
}
