// Raj's signature for the PSF certificate, as a data:image/png;base64 URI.
// Deliberately empty in the repository (it is public). The build fills it in from the
// ACADEMY_SIGNATURE GitHub secret just before the app is built; without it the certificate
// shows the signature line with no signature.
const signature: string = '';
export default signature;
