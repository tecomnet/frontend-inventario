import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Importador from '../pages/Importador';

const notify = vi.fn();
const notifyError = vi.fn();

vi.mock('../components/AppLayout', () => ({ default: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock('../context/UIContext', () => ({ useUI: () => ({ notify, notifyError }) }));
vi.mock('../hooks/usePermisos', () => ({ usePermisos: () => ({ puedeEscribir: true }) }));

let enviado: FormData | null = null;

const json = (data: unknown) =>
  new Response(JSON.stringify(data), { status: 200, headers: { 'Content-Type': 'application/json' } });

describe('Importador', () => {
  beforeEach(() => {
    enviado = null;
    notify.mockReset();
    notifyError.mockReset();
    vi.stubGlobal('fetch', vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === 'POST') {
        enviado = init.body as FormData;
        return json({ exito: true, total: 3 });
      }
      return json({ data: [{ id: 9, descripcion: 'Plástico' }], totalRecords: 1, page: 1, pageSize: 100 });
    }));
  });

  it('elige el material por nombre y manda su id', async () => {
    const user = userEvent.setup();
    const { container } = render(<Importador />);

    await screen.findByRole('option', { name: 'Plástico' });
    await user.selectOptions(screen.getByLabelText('Material'), 'Plástico');
    const archivo = container.querySelector<HTMLInputElement>('input[type="file"]')!;
    Object.defineProperty(archivo, 'files', { value: [new File(['a'], 'inventario.csv')], writable: true });
    fireEvent.change(archivo);
    await user.click(screen.getByRole('button', { name: /Importar archivo/ }));

    await waitFor(() => expect(notify).toHaveBeenCalledWith('Importación exitosa. Registros: 3', 'success'));
    expect(enviado?.get('material')).toBe('9');
  });
});