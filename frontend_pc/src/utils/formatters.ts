export function formatearMoneda(valor: string | number | null | undefined): string {
  if (valor === null || valor === undefined || valor === "") return "—";
  return `$${Number(valor).toLocaleString("es-MX", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatearTelefonoInput(valor: string): string {
  const digitos = valor.replace(/\D/g, "").slice(0, 10);
  if (digitos.length <= 3) return digitos;
  if (digitos.length <= 6) return `${digitos.slice(0, 3)}-${digitos.slice(3)}`;
  return `${digitos.slice(0, 3)}-${digitos.slice(3, 6)}-${digitos.slice(6)}`;
}

export function formatearTelefonoDisplay(telefono: string | null | undefined): string {
  if (!telefono) return "";
  const limpio = formatearTelefonoInput(telefono);
  return limpio ? `+52 ${limpio}` : "";
}

export function limpiarTelefonoParaBackend(telefono: string | null | undefined): string | null {
  if (!telefono) return null;
  const digitos = telefono.replace(/\D/g, "");
  return digitos.length > 0 ? digitos : null;
}

export function formatearFecha(fechaIso: string | null | undefined, conHora = false): string {
  if (!fechaIso) return "—";
  const opciones: Intl.DateTimeFormatOptions = conHora
    ? { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }
    : { year: "numeric", month: "short", day: "numeric" };
  return new Date(fechaIso).toLocaleString("es-MX", opciones);
}

export function resolverUrlMedia(url: string | null | undefined): string | null {
  if (!url) return null;

  // Si viene con el host interno de Docker (ej. http://backend:8000/media/...), extraemos solo /media/...
  if (url.includes("://backend")) {
    try {
      return new URL(url).pathname;
    } catch {
      return url;
    }
  }

  return url.startsWith("/") || url.startsWith("http") ? url : `/${url}`;
}
