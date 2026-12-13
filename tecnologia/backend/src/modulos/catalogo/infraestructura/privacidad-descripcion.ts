import type { ComprobacionPrivacidad007 } from '../aplicacion/puertos/asistencia-ia.js';

const lugares = /\b(?:San Juan Bautista|Carmen Alto|Jesús Nazareno|Andrés Avelino Cáceres Dorregaray|Ayacucho)\b/giu;
const indicio = /(?:@|\b(?:correo|arroba|contacto|celular|tel[eé]fono|dni|pasaporte|domicilio|direcci[oó]n exacta|documento de identidad|mi nombre|me llamo)\b|\b(?:jr\.|jir[oó]n|avenida|av\.)\s+\p{L})/iu;
const nombres = /\b(?:[\p{Lu}][\p{Ll}\p{M}]+\s+){1,}[\p{Lu}][\p{Ll}\p{M}]+\b/u;
const conContexto = /\b(?:llamar a|coordinar con|preguntar por|a nombre de)\s+\p{L}/iu;

export const evaluarPrivacidad: ComprobacionPrivacidad007 = texto => {
  const forma = texto.normalize('NFKC');
  if (/[\p{Cf}]/u.test(forma)) return 'dudoso';
  if (/[^\s@]+@[^\s@]+\.[^\s@]+/u.test(forma) || /(?:\d[ .()+-]*){7,}/u.test(forma)
      || /\b(?:jr\.|jir[oó]n|avenida|av\.|calle)\s+[^\d\n]{1,70}\d{1,5}\b/iu.test(forma)) return 'detectado';
  const sinLugar = forma.replace(lugares, ' ');
  return indicio.test(sinLugar) || conContexto.test(sinLugar) || nombres.test(sinLugar) ? 'dudoso' : 'apta';
};
