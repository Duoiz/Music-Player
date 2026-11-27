/**
 * Guards shared by the routes: only real video ids get through, and logins are
 * removed from anything that is logged or sent back.
 */

const VIDEO_ID = /^[A-Za-z0-9_-]{6,20}$/

function isValidVideoId(id) {
	return typeof id === 'string' && VIDEO_ID.test(id) && !id.startsWith('-')
}

/** Hides `user:password@` in addresses, such as the proxy URL inside a failed command. */
function redactSecrets(text) {
	return String(text ?? '').replace(/\/\/[^/\s:@"']+:[^/\s@"']+@/g, '//[hidden]@')
}

module.exports = { isValidVideoId, redactSecrets }
