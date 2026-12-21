import { useState } from 'react';
import AppLayout from '../components/AppLayout';
import CampoError from '../components/CampoError';
import ConfirmarBaja from '../components/ConfirmarBaja';
import Paginacion from '../components/Paginacion';
import { SelectCatalogo } from '../components/SelectCatalogo';
import { useUI } from '../context/UIContext';
import { nombreDe, useCatalogo } from '../hooks/useCatalogo';
import { useErroresForm } from '../hooks/useErroresForm';
import { usePermisos } from '../hooks/usePermisos';
import { API, getJSON, sendJSON } from '../lib/api';
import type { CreateGasto, Gasto, UpdateGasto } from '../lib/api-types';
import { fecha, isoToInput } from '../lib/format';
import type { Filtros } from '../lib/paged';
import { useListadoPaginado } from '../lib/useListadoPaginado';

const ESTATUS_GASTO: Record<number, string> = { 1: 'Pendiente', 2: 'Registrado', 3: 'Aplicado' };

interface FormGasto {
  id: number;
  empresaId: number | null;
  udnId: number | null;
  tipoDeGastoId: number | null;
  metodoDePagoId: number | null;
  estatusGastoId: number | null;
  fecha: string;
  monto: string;
  referenciaDocumento: string;
  uuidGasto: string;
  rfcEmisor: string;
  razonSocialEmisor: string;
}

const vacio: FormGasto = {
  id: 0, empresaId: null, udnId: null, tipoDeGastoId: null, metodoDePagoId: null, estatusGastoId: null,
  fecha: '', monto: '', referenciaDocumento: '', uuidGasto: '', rfcEmisor: '', razonSocialEmisor: '',
};
const CAMPOS = [
  'empresaId', 'udnId', 'tipoDeGastoId', 'metodoDePagoId', 'estatusGastoId', 'fecha', 'monto',
  'referenciaDocumento', 'uuidGasto', 'rfcEmisor', 'razonSocialEmisor',
] as const;

const filtrosVacios = {
  empresaId: null as number | null,
  udnId: null as number | null,
  tipoDeGastoId: null as number | null,
  metodoDePagoId: null as number | null,
  estatusGastoId: null as number | null,
  fechaDesde: '',
  fechaHasta: '',
};

const moneda = (n: number) => n.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' });

const opcionesEstatus = Object.entries(ESTATUS_GASTO).map(([id, nombre]) => (
  <option key={id} value={id}>{nombre}</option>
));

export default function Gastos() {
  const { notify, notifyError } = useUI();
  const { puedeEscribir } = usePermisos();
  const [filtros, setFiltros] = useState(filtrosVacios);
  const [aplicados, setAplicados] = useState<Filtros>({});
  const listado = useListadoPaginado<Gasto>(`${API}/Gastos`, aplicados);
  const { items, estado, errMsg } = listado;
  const empresas = useCatalogo('empresas');
  const udns = useCatalogo('udn');
  const tipos = useCatalogo('tiposDeGasto');
  const metodos = useCatalogo('metodosDePago');

  const [vista, setVista] = useState<'lista' | 'form'>('lista');
  const [form, setForm] = useState<FormGasto>(vacio);
  const [guardando, setGuardando] = useState(false);
  const [aBorrar, setABorrar] = useState<Gasto | null>(null);
  const [borrando, setBorrando] = useState(false);
  const errores = useErroresForm(CAMPOS);
  const columnas = puedeEscribir ? 10 : 9;

  const filtrar = (ev: React.FormEvent) => {
    ev.preventDefault();
    setAplicados(filtros);
    listado.irA(1);
  };
  const limpiarFiltros = () => {
    setFiltros(filtrosVacios);
    setAplicados({});
    listado.irA(1);
  };

  const abrirForm = (f: FormGasto) => {
    setForm(f);
    errores.limpiar();
    setVista('form');
    window.scrollTo(0, 0);
  };
  const abrirEdicion = async (id: number) => {
    try {
      const g = await getJSON<Gasto>(`${API}/Gastos/${id}`);
      abrirForm({
        id: g.id, empresaId: g.empresaId, udnId: g.udnId, tipoDeGastoId: g.tipoDeGastoId,
        metodoDePagoId: g.metodoDePagoId, estatusGastoId: g.estatusGastoId,
        fecha: isoToInput(g.fecha), monto: String(g.monto), referenciaDocumento: g.referenciaDocumento,
        uuidGasto: g.uuidGasto, rfcEmisor: g.rfcEmisor, razonSocialEmisor: g.razonSocialEmisor,
      });
    } catch (err) {
      notifyError(err, 'No se pudo cargar el gasto');
    }
  };

  const set = <K extends keyof FormGasto>(k: K, v: FormGasto[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    errores.limpiar(k);
  };

  const guardar = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const { empresaId, udnId, tipoDeGastoId, metodoDePagoId, estatusGastoId } = form;
    if (!empresaId || !udnId || !tipoDeGastoId || !metodoDePagoId || !estatusGastoId || !form.fecha || !form.monto) {
      notify('Completa empresa, UDN, tipo de gasto, método de pago, estatus, fecha y monto.');
      return;
    }
    const isEdit = form.id > 0;
    const base = {
      empresaId, udnId, tipoDeGastoId, metodoDePagoId, estatusGastoId,
      fecha: form.fecha,
      monto: Number(form.monto),
      referenciaDocumento: form.referenciaDocumento.trim(),
      uuidGasto: form.uuidGasto.trim(),
      rfcEmisor: form.rfcEmisor.trim(),
      razonSocialEmisor: form.razonSocialEmisor.trim(),
    } satisfies CreateGasto;
    setGuardando(true);
    try {
      if (isEdit) await sendJSON('PUT', `${API}/Gastos/${form.id}`, { id: form.id, ...base } satisfies UpdateGasto);
      else await sendJSON('POST', `${API}/Gastos`, base);
      notify(isEdit ? 'Gasto actualizado.' : 'Gasto registrado.', 'success');
      await listado.recargar();
      setVista('lista');
    } catch (err) {
      errores.capturar(err, 'No se pudo guardar el gasto');
    } finally {
      setGuardando(false);
    }
  };

  const confirmarBaja = async () => {
    if (!aBorrar) return;
    setBorrando(true);
    try {
      await sendJSON('DELETE', `${API}/Gastos/${aBorrar.id}`);
      notify('Gasto dado de baja.', 'success');
      setABorrar(null);
      await listado.recargar();
    } catch (err) {
      notifyError(err, 'No se pudo dar de baja el gasto');
    } finally {
      setBorrando(false);
    }
  };

  return (
    <AppLayout active="gastos">
      {vista === 'form' ? (
        <form onSubmit={guardar} noValidate>
          <div className="d-flex justify-content-between align-items-end mb-4 flex-wrap gap-3">
            <div>
              <span className="eyebrow">Gastos</span>
              <h1 className="page-title mb-0">{form.id > 0 ? `Editar gasto ${form.id}` : 'Nuevo gasto'}</h1>
            </div>
            <div className="entity-actions">
              <button type="button" className="btn btn-secondary px-4" onClick={() => setVista('lista')}>Cancelar</button>
              <button type="submit" className="btn btn-tec px-4" disabled={guardando}>Guardar gasto</button>
            </div>
          </div>

          <div className="form-card">
            <div className="row g-3">
              <div className="col-md-6 form-group"><label htmlFor="gasto-empresa">Empresa</label>
                <SelectCatalogo id="gasto-empresa" catalogo="empresas" value={form.empresaId} invalido={!!errores.de('empresaId')} required
                  onChange={(id) => { set('empresaId', id); set('udnId', null); }} />
                <CampoError mensajes={errores.de('empresaId')} /></div>
              <div className="col-md-6 form-group"><label htmlFor="gasto-udn">UDN</label>
                <SelectCatalogo id="gasto-udn" catalogo="udn" value={form.udnId} empresaId={form.empresaId} invalido={!!errores.de('udnId')} required
                  onChange={(id) => set('udnId', id)} />
                <CampoError mensajes={errores.de('udnId')} /></div>
              <div className="col-md-6 form-group"><label htmlFor="gasto-tipo">Tipo de gasto</label>
                <SelectCatalogo id="gasto-tipo" catalogo="tiposDeGasto" value={form.tipoDeGastoId} invalido={!!errores.de('tipoDeGastoId')} required
                  onChange={(id) => set('tipoDeGastoId', id)} />
                <CampoError mensajes={errores.de('tipoDeGastoId')} /></div>
              <div className="col-md-6 form-group"><label htmlFor="gasto-metodo">Método de pago</label>
                <SelectCatalogo id="gasto-metodo" catalogo="metodosDePago" value={form.metodoDePagoId} invalido={!!errores.de('metodoDePagoId')} required
                  onChange={(id) => set('metodoDePagoId', id)} />
                <CampoError mensajes={errores.de('metodoDePagoId')} /></div>
              <div className="col-md-4 form-group"><label htmlFor="gasto-estatus">Estatus</label>
                <select id="gasto-estatus" aria-invalid={!!errores.de('estatusGastoId')} value={form.estatusGastoId ?? ''} required
                  onChange={(e) => set('estatusGastoId', Number(e.target.value) || null)}>
                  <option value="">— Selecciona —</option>
                  {opcionesEstatus}
                </select>
                <CampoError mensajes={errores.de('estatusGastoId')} /></div>
              <div className="col-md-4 form-group"><label htmlFor="gasto-fecha">Fecha</label>
                <input id="gasto-fecha" type="date" aria-invalid={!!errores.de('fecha')} value={form.fecha} required
                  onChange={(e) => set('fecha', e.target.value)} />
                <CampoError mensajes={errores.de('fecha')} /></div>
              <div className="col-md-4 form-group"><label htmlFor="gasto-monto">Monto</label>
                <input id="gasto-monto" type="number" min={0} step={0.01} aria-invalid={!!errores.de('monto')} value={form.monto} required
                  onChange={(e) => set('monto', e.target.value)} />
                <CampoError mensajes={errores.de('monto')} /></div>
              <div className="col-md-6 form-group"><label htmlFor="gasto-referencia">Referencia del documento</label>
                <input id="gasto-referencia" type="text" aria-invalid={!!errores.de('referenciaDocumento')} value={form.referenciaDocumento}
                  onChange={(e) => set('referenciaDocumento', e.target.value)} />
                <CampoError mensajes={errores.de('referenciaDocumento')} /></div>
              <div className="col-md-6 form-group"><label htmlFor="gasto-uuid">UUID</label>
                <input id="gasto-uuid" type="text" aria-invalid={!!errores.de('uuidGasto')} value={form.uuidGasto}
                  onChange={(e) => set('uuidGasto', e.target.value)} />
                <CampoError mensajes={errores.de('uuidGasto')} /></div>
              <div className="col-md-6 form-group"><label htmlFor="gasto-rfc">RFC del emisor</label>
                <input id="gasto-rfc" type="text" aria-invalid={!!errores.de('rfcEmisor')} value={form.rfcEmisor}
                  onChange={(e) => set('rfcEmisor', e.target.value)} />
                <CampoError mensajes={errores.de('rfcEmisor')} /></div>
              <div className="col-md-6 form-group"><label htmlFor="gasto-razon">Razón social del emisor</label>
                <input id="gasto-razon" type="text" aria-invalid={!!errores.de('razonSocialEmisor')} value={form.razonSocialEmisor}
                  onChange={(e) => set('razonSocialEmisor', e.target.value)} />
                <CampoError mensajes={errores.de('razonSocialEmisor')} /></div>
            </div>
          </div>
        </form>
      ) : (
        <>
          <div className="d-flex justify-content-between align-items-center mb-4 flex-wrap gap-3">
            <div>
              <span className="eyebrow">Contabilidad</span>
              <h1 className="page-title mb-0">Gastos</h1>
            </div>
            {puedeEscribir && <button className="btn btn-tec" onClick={() => abrirForm(vacio)}><i className="bi bi-plus-lg" /> Nuevo gasto</button>}
          </div>

          <form className="filter-panel" onSubmit={filtrar}>
            <div className="form-group">
              <label htmlFor="gastos-filtro-empresa">Empresa</label>
              <SelectCatalogo id="gastos-filtro-empresa" catalogo="empresas" value={filtros.empresaId}
                onChange={(id) => setFiltros((f) => ({ ...f, empresaId: id, udnId: null }))} />
            </div>
            <div className="form-group">
              <label htmlFor="gastos-filtro-udn">UDN</label>
              <SelectCatalogo id="gastos-filtro-udn" catalogo="udn" value={filtros.udnId} empresaId={filtros.empresaId}
                onChange={(id) => setFiltros((f) => ({ ...f, udnId: id }))} />
            </div>
            <div className="form-group">
              <label htmlFor="gastos-filtro-tipo">Tipo de gasto</label>
              <SelectCatalogo id="gastos-filtro-tipo" catalogo="tiposDeGasto" value={filtros.tipoDeGastoId}
                onChange={(id) => setFiltros((f) => ({ ...f, tipoDeGastoId: id }))} />
            </div>
            <div className="form-group">
              <label htmlFor="gastos-filtro-metodo">Método de pago</label>
              <SelectCatalogo id="gastos-filtro-metodo" catalogo="metodosDePago" value={filtros.metodoDePagoId}
                onChange={(id) => setFiltros((f) => ({ ...f, metodoDePagoId: id }))} />
            </div>
            <div className="form-group">
              <label htmlFor="gastos-filtro-estatus">Estatus</label>
              <select id="gastos-filtro-estatus" value={filtros.estatusGastoId ?? ''}
                onChange={(e) => setFiltros((f) => ({ ...f, estatusGastoId: Number(e.target.value) || null }))}>
                <option value="">— Selecciona —</option>
                {opcionesEstatus}
              </select>
            </div>
            <div className="form-group">
              <label htmlFor="gastos-filtro-desde">Fecha desde</label>
              <input id="gastos-filtro-desde" type="date" value={filtros.fechaDesde}
                onChange={(e) => setFiltros((f) => ({ ...f, fechaDesde: e.target.value }))} />
            </div>
            <div className="form-group">
              <label htmlFor="gastos-filtro-hasta">Fecha hasta</label>
              <input id="gastos-filtro-hasta" type="date" value={filtros.fechaHasta}
                onChange={(e) => setFiltros((f) => ({ ...f, fechaHasta: e.target.value }))} />
            </div>
            <button className="btn btn-tec" type="submit"><i className="bi bi-funnel" /> Filtrar</button>
            <button className="btn btn-secondary" type="button" onClick={limpiarFiltros}>Limpiar filtros</button>
          </form>

          <div className="table-card p-3">
            <div className="table-responsive">
              <table className="table table-cat align-middle">
                <thead>
                  <tr>
                    <th>Fecha</th><th>Empresa</th><th>UDN</th><th>Tipo de gasto</th><th>Método de pago</th>
                    <th>Emisor</th><th>Referencia / UUID</th><th className="text-end">Monto</th><th>Estatus</th>
                    {puedeEscribir && <th className="text-end">Acciones</th>}
                  </tr>
                </thead>
                <tbody>
                  {estado === 'cargando' && <tr><td colSpan={columnas} className="text-center text-muted py-4">Cargando…</td></tr>}
                  {estado === 'error' && <tr><td colSpan={columnas} className="text-center text-danger py-4">{errMsg || 'No se pudo cargar.'}</td></tr>}
                  {estado === 'ok' && items.length === 0 && <tr><td colSpan={columnas} className="text-center text-muted py-4">Sin registros.</td></tr>}
                  {estado === 'ok' && items.map((g) => (
                    <tr key={g.id}>
                      <td>{fecha(g.fecha)}</td>
                      <td>{nombreDe(empresas, g.empresaId)}</td>
                      <td>{nombreDe(udns, g.udnId, (u) => u.empresaId === g.empresaId)}</td>
                      <td>{nombreDe(tipos, g.tipoDeGastoId)}</td>
                      <td>{nombreDe(metodos, g.metodoDePagoId)}</td>
                      <td><div>{g.razonSocialEmisor || '-'}</div><small>{g.rfcEmisor}</small></td>
                      <td><div>{g.referenciaDocumento || '-'}</div><small>{g.uuidGasto}</small></td>
                      <td className="text-end">{moneda(g.monto)}</td>
                      <td>{ESTATUS_GASTO[g.estatusGastoId] ?? g.estatusGastoId}</td>
                      {puedeEscribir && (
                        <td className="text-end">
                          <button className="action-btn edit" title="Editar" aria-label={`Editar gasto ${g.id}`} onClick={() => abrirEdicion(g.id)}><i className="bi bi-pencil" /></button>
                          <button className="action-btn disable" title="Dar de baja" aria-label={`Dar de baja gasto ${g.id}`} onClick={() => setABorrar(g)}><i className="bi bi-slash-circle" /></button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <Paginacion
            page={listado.page} pageSize={listado.pageSize}
            totalRecords={listado.totalRecords} totalPages={listado.totalPages}
            onPage={listado.irA} onPageSize={listado.cambiarPageSize}
            etiqueta="gastos"
          />
          <ConfirmarBaja
            mensaje={aBorrar ? `¿Dar de baja el gasto ${aBorrar.id} por ${moneda(aBorrar.monto)}?` : null}
            procesando={borrando}
            onConfirmar={confirmarBaja}
            onCancelar={() => setABorrar(null)}
          />
        </>
      )}
    </AppLayout>
  );
}
