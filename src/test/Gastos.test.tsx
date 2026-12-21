import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import Gastos from '../pages/Gastos';
import type { ApiError } from '../lib/api';

const notify = vi.fn();
const notifyError = vi.fn();
let puedeEscribir = true;

vi.mock('../components/AppLayout', () => ({ default: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock('../context/UIContext', () => ({ useUI: () => ({ notify, notifyError }) }));
vi.mock('../hooks/usePermisos', () => ({ usePermisos: () => ({ puedeEscribir }) }));

const gasto = {
  id: 5, empresaId: 1, udnId: 2, tipoDeGastoId: 3, metodoDePagoId: 4, estatusGastoId: 1,
  uuidGasto: 'UUID-1', monto: 1500.5, referenciaDocumento: 'FAC-1', fecha: '2026-12-01T00:00:00',
  rfcEmisor: 'AAA010101AAA', razonSocialEmisor: 'Proveedor de Luz',
};

const datos: Record<string, unknown[]> = {
  '/api/Gastos': [gasto],
  '/api/Catalogos/empresas': [{ id: 1, descripcion: 'Tecomnet' }],
  '/api/Catalogos/unidadesnegocio': [{ id: 2, descripcion: 'Norte', empresaId: 1 }],
  '/api/Catalogos/tiposdegasto': [{ id: 3, descripcion: 'Servicios' }],
  '/api/Catalogos/metodosdepago': [{ id: 4, descripcion: 'Transferencia' }],
};

interface Llamada { url: string; method: string; body: unknown }
let llamadas: Llamada[] = [];
let respuestaEscritura: () => Response;

const json = (status: number, data?: unknown) =>
  new Response(data === undefined ? '' : JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });

const escrituras = () => llamadas.filter((l) => l.method !== 'GET');
const ultimoListado = () => llamadas.filter((l) => l.url.startsWith('/api/Gastos?')).at(-1)?.url;

function renderGastos() {
  render(
    <MemoryRouter>
      <Gastos />
    </MemoryRouter>,
  );
}

async function elegir(etiqueta: string, opcion: string) {
  const select = screen.getByLabelText(etiqueta);
  await within(select).findByRole('option', { name: opcion });
  await userEvent.selectOptions(select, opcion);
}

const escribir = (etiqueta: string, value: string) =>
  fireEvent.change(screen.getByLabelText(etiqueta), { target: { value } });

describe('Gastos', () => {
  beforeEach(() => {
    vi.stubGlobal('scrollTo', vi.fn());
    puedeEscribir = true;
    llamadas = [];
    respuestaEscritura = () => json(200);
    notify.mockReset();
    notifyError.mockReset();
    notifyError.mockImplementation((err: ApiError) => err.errores ?? {});
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      llamadas.push({ url, method, body: init?.body ? JSON.parse(String(init.body)) : undefined });
      if (method !== 'GET') return respuestaEscritura();
      if (url === '/api/Gastos/5') return json(200, gasto);
      const data = datos[url.split('?')[0]] ?? [];
      return json(200, { data, totalRecords: data.length, page: 1, pageSize: 10 });
    }));
  });

  it('lista los gastos con nombres en lugar de ids', async () => {
    renderGastos();

    expect(await screen.findByText('Proveedor de Luz')).toBeInTheDocument();
    for (const nombre of ['Tecomnet', 'Norte', 'Servicios', 'Transferencia', 'Pendiente', '01/12/2026', '$1,500.50']) {
      expect(await screen.findByRole('cell', { name: nombre })).toBeInTheDocument();
    }
  });

  it('filtra con todos los filtros y los limpia', async () => {
    const user = userEvent.setup();
    renderGastos();

    await elegir('Empresa', 'Tecomnet');
    await elegir('UDN', 'Norte');
    await elegir('Tipo de gasto', 'Servicios');
    await elegir('Método de pago', 'Transferencia');
    await elegir('Estatus', 'Pendiente');
    escribir('Fecha desde', '2026-12-01');
    escribir('Fecha hasta', '2026-12-31');
    await user.click(screen.getByRole('button', { name: 'Filtrar' }));

    await waitFor(() => expect(ultimoListado()).toBe(
      '/api/Gastos?page=1&pageSize=10&empresaId=1&udnId=2&tipoDeGastoId=3&metodoDePagoId=4&estatusGastoId=1&fechaDesde=2026-12-01&fechaHasta=2026-12-31',
    ));

    await user.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    await waitFor(() => expect(ultimoListado()).toBe('/api/Gastos?page=1&pageSize=10'));
  });

  it('registra un gasto con POST', async () => {
    const user = userEvent.setup();
    renderGastos();

    await user.click(screen.getByRole('button', { name: 'Nuevo gasto' }));
    await elegir('Empresa', 'Tecomnet');
    await elegir('UDN', 'Norte');
    await elegir('Tipo de gasto', 'Servicios');
    await elegir('Método de pago', 'Transferencia');
    await elegir('Estatus', 'Registrado');
    escribir('Fecha', '2026-12-10');
    escribir('Monto', '250.75');
    escribir('Referencia del documento', 'FAC-9');
    await user.click(screen.getByRole('button', { name: 'Guardar gasto' }));

    await waitFor(() => expect(notify).toHaveBeenCalledWith('Gasto registrado.', 'success'));
    expect(escrituras()).toEqual([{
      url: '/api/Gastos',
      method: 'POST',
      body: {
        empresaId: 1, udnId: 2, tipoDeGastoId: 3, metodoDePagoId: 4, estatusGastoId: 2,
        fecha: '2026-12-10', monto: 250.75, referenciaDocumento: 'FAC-9',
        uuidGasto: '', rfcEmisor: '', razonSocialEmisor: '',
      },
    }]);
  });

  it('no manda nada si faltan datos obligatorios', async () => {
    const user = userEvent.setup();
    renderGastos();

    await user.click(screen.getByRole('button', { name: 'Nuevo gasto' }));
    await user.click(screen.getByRole('button', { name: 'Guardar gasto' }));

    expect(notify).toHaveBeenCalledWith(expect.stringContaining('Completa empresa'));
    expect(escrituras()).toEqual([]);
  });

  it('edita un gasto con PUT y conserva lo demás', async () => {
    const user = userEvent.setup();
    renderGastos();

    await user.click(await screen.findByRole('button', { name: 'Editar gasto 5' }));
    await screen.findByLabelText('Monto');
    escribir('Monto', '2000');
    await user.click(screen.getByRole('button', { name: 'Guardar gasto' }));

    await waitFor(() => expect(notify).toHaveBeenCalledWith('Gasto actualizado.', 'success'));
    expect(escrituras()).toEqual([{
      url: '/api/Gastos/5', method: 'PUT', body: { ...gasto, fecha: '2026-12-01', monto: 2000 },
    }]);
  });

  it('da de baja con DELETE después de confirmar', async () => {
    const user = userEvent.setup();
    renderGastos();

    await user.click(await screen.findByRole('button', { name: 'Dar de baja gasto 5' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Dar de baja' }));

    await waitFor(() => expect(notify).toHaveBeenCalledWith('Gasto dado de baja.', 'success'));
    expect(escrituras()).toEqual([{ url: '/api/Gastos/5', method: 'DELETE', body: undefined }]);
  });

  it('muestra junto al campo el error que regresa la API', async () => {
    respuestaEscritura = () => json(400, {
      title: 'One or more validation errors occurred.', errors: { RfcEmisor: ['El RFC no es válido.'] },
    });
    const user = userEvent.setup();
    renderGastos();

    await user.click(await screen.findByRole('button', { name: 'Editar gasto 5' }));
    await user.click(await screen.findByRole('button', { name: 'Guardar gasto' }));

    expect(await screen.findByText('El RFC no es válido.')).toBeInTheDocument();
    expect(screen.getByLabelText('RFC del emisor')).toHaveAttribute('aria-invalid', 'true');
  });

  it('con rol de solo lectura no aparecen las acciones de escritura', async () => {
    puedeEscribir = false;
    renderGastos();

    await screen.findByText('Proveedor de Luz');
    expect(screen.queryByRole('button', { name: 'Nuevo gasto' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Editar gasto/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Dar de baja/ })).not.toBeInTheDocument();
  });
});
