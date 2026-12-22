export function verifiedPublicSubmitter(client, unitId) {
  if (!client || client.unitId !== unitId || typeof client.id !== 'string' || !client.id || typeof client.username !== 'string' || !client.username) {
    return { clientId: null, username: null };
  }
  return { clientId: client.id, username: client.username };
}
