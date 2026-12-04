import { describe, expect, test } from '@jest/globals';
import { tiposAvisoNegocio } from '../../../src/modulos/notificaciones/api-publica.js';
import { catalogoAvisos, enlaceDe, entregaInicialDe, prioridadDe } from '../../../src/modulos/notificaciones/dominio/catalogo-avisos.js';
import { asuntoAviso, enlaceDeBandeja, plantillaAviso } from '../../../src/modulos/notificaciones/dominio/plantillas-correo.js';

// T007, T008 y T009 · El catálogo cubre exactamente los 13 tipos y ni él ni las plantillas contienen datos de negocio ni de las partes (FR-602, FR-607, FR-608).
const sentinelas = [/@/, /\d{6,}/, /S\/\s?\d/, /\bPEN\b/, /<[a-z/!?]/i, /https?:\/\//];
const sinDatos = (texto: string) => { for (const s of sentinelas) expect(texto).not.toMatch(s); };

describe('catálogo', () => {
  test('contiene exactamente los 13 tipos de aviso de negocio', () => {
    expect(Object.keys(catalogoAvisos).sort()).toEqual([...tiposAvisoNegocio].sort());
    expect(tiposAvisoNegocio).toHaveLength(13);
  });
  test('11 tipos llevan correo y solo SOLICITUD_CAMBIADA y SOLICITUD_CERRADA no; solo SELECCION_RECIBIDA tiene prioridad', () => {
    const sin = tiposAvisoNegocio.filter(t => !catalogoAvisos[t].correo);
    expect(sin.sort()).toEqual(['SOLICITUD_CAMBIADA', 'SOLICITUD_CERRADA']);
    expect(tiposAvisoNegocio.filter(t => catalogoAvisos[t].correo)).toHaveLength(11);
    expect(tiposAvisoNegocio.filter(t => prioridadDe(t) === 1)).toEqual(['SELECCION_RECIBIDA']);
    for (const t of tiposAvisoNegocio) expect(entregaInicialDe(t)).toBe(catalogoAvisos[t].correo ? 'PENDIENTE' : 'NO_APLICA');
  });
  test('títulos de hasta 120 caracteres y mensajes de hasta 300, sin datos de las partes', () => {
    for (const e of Object.values(catalogoAvisos)) {
      expect(e.titulo.length).toBeGreaterThan(0); expect(e.titulo.length).toBeLessThanOrEqual(120);
      expect(e.mensaje.length).toBeGreaterThan(0); expect(e.mensaje.length).toBeLessThanOrEqual(300);
      sinDatos(e.titulo); sinDatos(e.mensaje);
    }
  });
  test('el enlace es relativo, usa solo el identificador del propio aviso y respeta el patrón del contrato', () => {
    const solicitudId = 'AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA'; const contratacionId = 'BBBBBBBB-BBBB-4BBB-8BBB-BBBBBBBBBBBB';
    for (const t of tiposAvisoNegocio) {
      const enlace = enlaceDe(t, { solicitudId, contratacionId });
      expect(enlace).toMatch(/^\/[a-z0-9/-]+$/);
      expect(enlace).toBe(catalogoAvisos[t].destino === 'CONTRATACION' ? `/contrataciones/${contratacionId.toLowerCase()}` : `/prestador/solicitudes/${solicitudId.toLowerCase()}`);
    }
  });
});

describe('plantillas del correo', () => {
  const url = 'https://wasimaki.example/';
  test('dos plantillas de texto plano con asunto fijo, sin datos y con un único enlace a la bandeja', () => {
    const general = plantillaAviso(url, false); const plazo = plantillaAviso(url, true);
    expect(general.asunto).toBe(asuntoAviso); expect(plazo.asunto).toBe(asuntoAviso);
    expect(general.texto).not.toBe(plazo.texto);
    expect(plazo.texto).toContain('requiere tu respuesta');
    for (const m of [general, plazo]) {
      expect([...m.texto.matchAll(/https?:\/\/\S+/g)].map(x => x[0])).toEqual(['https://wasimaki.example/avisos']);
      expect(m.texto).not.toMatch(/@|<|>|\d{4,}|S\/\s?\d/);
      expect(m.asunto).not.toMatch(/[\r\n]/);
    }
  });
  test('el enlace se arma sobre el origen configurado, con o sin ruta o barra final', () => {
    expect(enlaceDeBandeja('https://wasimaki.example')).toBe('https://wasimaki.example/avisos');
    expect(enlaceDeBandeja('https://127.0.0.1:8447/')).toBe('https://127.0.0.1:8447/avisos');
  });
  test('el texto no depende de ningún dato de entrada salvo la URL pública y la prioridad', () => {
    expect(plantillaAviso(url, false)).toEqual(plantillaAviso(url, false));
    expect(plantillaAviso('https://otro.example', false).texto).toContain('https://otro.example/avisos');
  });
});
