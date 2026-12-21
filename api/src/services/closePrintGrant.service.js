import jwt from 'jsonwebtoken';

const purpose = 'VORTICE_CLOSE_PRINT';
const jwtOptions = { audience:purpose, issuer:'Vortice', algorithm:'HS256' };

export function issueClosePrintGrant({ actorId, unitId, shiftId }) {
  return jwt.sign({ scope:purpose, actorId, unitId, shiftId }, process.env.JWT_SECRET, { ...jwtOptions, expiresIn:45 });
}

export function readClosePrintGrant(value) {
  try {
    const p = jwt.verify(value, process.env.JWT_SECRET, { audience:purpose, issuer:'Vortice', algorithms:['HS256'] });
    return p?.scope === purpose && p.actorId && p.unitId && p.shiftId ? p : null;
  } catch {
    return null;
  }
}
