package com.pixiformui.aem.submit;

import java.security.KeyFactory;
import java.security.PrivateKey;
import java.security.interfaces.ECPrivateKey;
import java.security.spec.ECPublicKeySpec;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * The session and submit logic behind the Secure Form servlets, with no Sling dependency so it can be unit tested.
 *
 * <p>Session: returns a CSRF token and the PFE1 encryption key with a fresh challenge. The challenge also goes in an
 * HttpOnly cookie, because the browser doesn't send it back with the form; the cookie keeps the last few, so several
 * forms on one page each keep theirs.
 *
 * <p>Submit: checks the Origin and the CSRF token, decrypts every {@code pfe1.} value with its field name and the
 * challenge it was sealed with, hands the values to your {@link Handler}, wipes the decrypted bytes, and replies in
 * the library's shape {@code { ok, message?, fieldErrors?, challenge }} with the next challenge.
 */
public final class PixiFormEndpoint {
    static final int MAX_CHALLENGES = 5;

    /** Your form handling: repeat the browser's checks, then store, send or forward the values. */
    public interface Handler {
        /**
         * @param values  every submitted field except encrypted ones (strings, numbers, booleans, lists, maps)
         * @param secrets the decrypted bytes of each encrypted field, by name; wiped after this returns
         */
        Result handle(Map<String, Object> values, Map<String, byte[]> secrets) throws Exception;
    }

    /** What the handler decided. {@code fieldErrors} show under their fields. */
    public static final class Result {
        final boolean ok;
        final String message;
        final Map<String, String> fieldErrors;

        private Result(boolean ok, String message, Map<String, String> fieldErrors) {
            this.ok = ok;
            this.message = message;
            this.fieldErrors = fieldErrors;
        }

        public static Result ok(String message) { return new Result(true, message, null); }

        public static Result fail(String message, Map<String, String> fieldErrors) { return new Result(false, message, fieldErrors); }
    }

    /** An HTTP reply: status, JSON body, and the new value of the challenge cookie. */
    public static final class Reply {
        public final int status;
        public final Map<String, Object> body;
        public final String challengeCookie;

        Reply(int status, Map<String, Object> body, String challengeCookie) {
            this.status = status;
            this.body = body;
            this.challengeCookie = challengeCookie;
        }
    }

    private final Map<String, PrivateKey> keys;
    private final String kid;
    private final String spki;
    private final Tokens tokens;
    private final Set<String> allowedOrigins;

    /**
     * @param privateKeyPem  the PFE1 private key, P-256 PKCS#8 PEM (from a secret, never from the repository)
     * @param tokens         signs challenges and CSRF tokens (the same secret on every publish instance)
     * @param allowedOrigins the sites allowed to post, such as {@code https://www.example.com}
     */
    public PixiFormEndpoint(String privateKeyPem, Tokens tokens, Set<String> allowedOrigins) throws Exception {
        Pfe.LoadedKey k = Pfe.loadKey(privateKeyPem);
        ECPrivateKey priv = (ECPrivateKey) k.key();
        byte[] der = KeyFactory.getInstance("EC").generatePublic(new ECPublicKeySpec(Pfe.multiply(priv), priv.getParams())).getEncoded();
        this.keys = Map.of(k.kid(), k.key());
        this.kid = k.kid();
        this.spki = Base64.getUrlEncoder().withoutPadding().encodeToString(der);
        this.tokens = tokens;
        this.allowedOrigins = Set.copyOf(allowedOrigins);
        if (this.allowedOrigins.isEmpty()) throw new IllegalArgumentException("List at least one allowed origin.");
    }

    /** GET /session. */
    public Reply session(String currentCookie) {
        String challenge = tokens.issue(Tokens.CHALLENGE);
        Map<String, Object> encryption = new LinkedHashMap<>();
        encryption.put("alg", "PFE1");
        encryption.put("kid", kid);
        encryption.put("spki", spki);
        encryption.put("challenge", challenge);
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("csrfToken", tokens.issue(Tokens.CSRF));
        body.put("encryption", encryption);
        return new Reply(200, body, cookieWith(validChallenges(currentCookie), null, challenge));
    }

    /** POST /submit with the parsed JSON body. */
    public Reply submit(String origin, String csrfToken, String currentCookie, Map<String, Object> body, Handler handler) {
        List<String> known = validChallenges(currentCookie);
        if (origin == null || !allowedOrigins.contains(origin)) return reply(403, false, "This site can't send this form.", null, known, null);
        if (!tokens.verify(Tokens.CSRF, csrfToken)) return reply(403, false, "Your session expired. Reload the page and try again.", null, known, null);
        if (body == null) return reply(400, false, "The form couldn't be read.", null, known, null);

        Map<String, Object> values = new LinkedHashMap<>();
        Map<String, byte[]> secrets = new LinkedHashMap<>();
        String used = null;
        try {
            for (Map.Entry<String, Object> e : body.entrySet()) {
                Object v = e.getValue();
                if (!(v instanceof String) || !((String) v).startsWith("pfe1.")) { values.put(e.getKey(), v); continue; }
                // Every encrypted field of one submission was sealed with the same challenge: find it once.
                byte[] plain = null;
                for (String c : used == null ? known : List.of(used)) {
                    try { plain = Pfe.open((String) v, keys, c + "|" + e.getKey()); used = c; break; }
                    catch (Pfe.PfeException ignored) { /* try the next challenge */ }
                }
                if (plain == null) return reply(400, false, "Your session expired. Please send the form again.", null, known, null);
                secrets.put(e.getKey(), plain);
            }
            Result r;
            try { r = handler.handle(values, secrets); }
            catch (Exception ex) { return reply(500, false, "Something went wrong. Please try again.", null, known, used); }
            return reply(r.ok ? 200 : 422, r.ok, r.message, r.fieldErrors, known, used);
        } finally {
            for (byte[] s : secrets.values()) Arrays.fill(s, (byte) 0);
        }
    }

    private Reply reply(int status, boolean ok, String message, Map<String, String> fieldErrors, List<String> known, String used) {
        String next = tokens.issue(Tokens.CHALLENGE);
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("ok", ok);
        if (message != null) body.put("message", message);
        if (fieldErrors != null && !fieldErrors.isEmpty()) body.put("fieldErrors", fieldErrors);
        body.put("challenge", next); // the library uses it for the next attempt
        return new Reply(status, body, cookieWith(known, used, next));
    }

    /** The cookie's challenges that are still valid, newest last. */
    List<String> validChallenges(String cookie) {
        List<String> out = new ArrayList<>();
        if (cookie == null) return out;
        for (String c : cookie.split("\\.")) if (tokens.verify(Tokens.CHALLENGE, c) && !out.contains(c)) out.add(c);
        return out;
    }

    /** Drops the used challenge (one use per form), adds the new one, keeps the newest few. */
    private static String cookieWith(List<String> known, String used, String added) {
        List<String> list = new ArrayList<>(known);
        if (used != null) list.remove(used);
        list.add(added);
        while (list.size() > MAX_CHALLENGES) list.remove(0);
        return String.join(".", list);
    }
}
