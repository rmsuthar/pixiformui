package com.pixiformui.aem.submit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.KeyFactory;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.PublicKey;
import java.security.SecureRandom;
import java.security.interfaces.ECPublicKey;
import java.security.spec.ECGenParameterSpec;
import java.security.spec.X509EncodedKeySpec;
import java.util.Arrays;
import java.util.Base64;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import javax.crypto.Cipher;
import javax.crypto.KeyAgreement;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import org.junit.jupiter.api.Test;

class PixiFormEndpointTest {
    // A throwaway P-256 key used only by this test (its private number, wrapped as PKCS#8 PEM below). Never use it
    // anywhere else.
    static final String TEST_KEY_D = "5e471002315dc1a93855f20ba380beda0c6c32af4b3a5f9d582ec7851760dc85";
    static final String TEST_KEY = "-----BEGIN PRIVATE KEY-----\n"
        + Base64.getEncoder().encodeToString(HexFormat.of().parseHex("3041020100301306072a8648ce3d020106082a8648ce3d030107042730250201010420" + TEST_KEY_D))
        + "\n-----END PRIVATE KEY-----\n";
    static final byte[] SECRET = "test-only-secret-0123456789abcdef0123".getBytes(StandardCharsets.UTF_8);
    static final long CENTURY = 100L * 365 * 24 * 3600 * 1000;
    static final String ORIGIN = "https://portal.example";

    // Made by the library's browser code (sealBytes in src/lib/security/envelope.ts) for this key, with a challenge
    // and CSRF token that Tokens(SECRET, CENTURY) issued.
    static final String VECTOR_KID = "Ksj5HqzFy1GZTXZj";
    static final String VECTOR_SPKI = "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEDWMdRHdQbaeSrlkygdmYNNs1MBV3JWx8zSJsQtM8-CjCca3fBzkuFGZuWupgg9iuHnLluvwWE6u32lK9_--myg";
    static final String VECTOR_CHALLENGE = "AAAEgHL4ND2cc-nxFqfgsG06tep5SKjYjcJI1Tw34tRWyB1tECUpVg";
    static final String VECTOR_CSRF = "AAAEgHL4NFfP6OPKmOThU5suM-7sGGOzNG6H3ywE8u2bXN83seEYCg";
    static final String VECTOR_ENVELOPE = "pfe1.Ksj5HqzFy1GZTXZj.BAhFOUzf-vEb8a-GED7jCaW6v2ZUKuiW6rGQxYzOBSldZlf1--KowOe1n8E1l6SnShww8xJ4A_GUXGyIiSb_xSY.7U3BBcCNvT67iEB5.IA1uB_VjgsWnW95G4uIxYClNE7c7DPj6RaZoxhVinAvC";

    static PixiFormEndpoint endpoint(long ttl) throws Exception {
        return new PixiFormEndpoint(TEST_KEY, new Tokens(SECRET, ttl), Set.of(ORIGIN));
    }

    /** Records what the handler received. */
    static final class Capture implements PixiFormEndpoint.Handler {
        Map<String, Object> values;
        Map<String, String> secrets;

        @Override
        public PixiFormEndpoint.Result handle(Map<String, Object> v, Map<String, byte[]> s) {
            values = v;
            secrets = new HashMap<>();
            s.forEach((k, b) -> secrets.put(k, new String(b, StandardCharsets.UTF_8)));
            return PixiFormEndpoint.Result.ok("Thanks");
        }
    }

    /** A session reply, as the browser sees it. */
    static final class Session {
        final String csrf, kid, spki, challenge, cookie;

        Session(PixiFormEndpoint.Reply r) {
            Map<?, ?> enc = (Map<?, ?>) r.body.get("encryption");
            csrf = (String) r.body.get("csrfToken");
            kid = (String) enc.get("kid");
            spki = (String) enc.get("spki");
            challenge = (String) enc.get("challenge");
            cookie = r.challengeCookie;
        }
    }

    static Map<String, Object> body(Object... kv) {
        Map<String, Object> m = new LinkedHashMap<>();
        for (int i = 0; i < kv.length; i += 2) m.put((String) kv[i], kv[i + 1]);
        return m;
    }

    @Test
    void decryptsWhatTheLibrarySealed() throws Exception {
        PixiFormEndpoint ep = endpoint(CENTURY);
        Session s = new Session(ep.session(null));
        assertEquals(VECTOR_KID, s.kid, "key id matches the library's");
        assertEquals(VECTOR_SPKI, s.spki, "public key matches the library's");

        Capture h = new Capture();
        PixiFormEndpoint.Reply r = ep.submit(ORIGIN, VECTOR_CSRF, VECTOR_CHALLENGE, body("email", "a@b.co", "password", VECTOR_ENVELOPE), h);
        assertEquals(200, r.status);
        assertEquals(true, r.body.get("ok"));
        assertEquals("correct horse ✓", h.secrets.get("password"));
        assertEquals(Map.of("email", "a@b.co"), h.values, "encrypted fields are not in values");
        assertFalse(r.challengeCookie.contains(VECTOR_CHALLENGE), "the used challenge leaves the cookie");
        assertTrue(r.challengeCookie.contains((String) r.body.get("challenge")), "the next challenge is in the cookie");
    }

    @Test
    void sessionsWorkAcrossInstances() throws Exception {
        Session s = new Session(endpoint(CENTURY).session(null));
        assertEquals(54, s.challenge.length());
        Capture h = new Capture();
        PixiFormEndpoint.Reply r = endpoint(CENTURY).submit(ORIGIN, s.csrf, s.cookie, body("password", seal(s, s.challenge, "password", "hunter2")), h);
        assertEquals(200, r.status);
        assertEquals("hunter2", h.secrets.get("password"));
    }

    @Test
    void nextAttemptUsesTheRotatedChallenge() throws Exception {
        PixiFormEndpoint ep = endpoint(CENTURY);
        Session s = new Session(ep.session(null));
        PixiFormEndpoint.Reply first = ep.submit(ORIGIN, s.csrf, s.cookie, body("password", seal(s, s.challenge, "password", "one")), new Capture());
        Capture h = new Capture();
        String next = (String) first.body.get("challenge");
        PixiFormEndpoint.Reply second = ep.submit(ORIGIN, s.csrf, first.challengeCookie, body("password", seal(s, next, "password", "two")), h);
        assertEquals(200, second.status);
        assertEquals("two", h.secrets.get("password"));
    }

    @Test
    void refusesAReplayOnceTheChallengeWasUsed() throws Exception {
        PixiFormEndpoint ep = endpoint(CENTURY);
        Session s = new Session(ep.session(null));
        Map<String, Object> b = body("password", seal(s, s.challenge, "password", "x"));
        PixiFormEndpoint.Reply first = ep.submit(ORIGIN, s.csrf, s.cookie, b, new Capture());
        assertEquals(200, first.status);
        assertEquals(400, ep.submit(ORIGIN, s.csrf, first.challengeCookie, b, new Capture()).status);
    }

    @Test
    void keepsAChallengePerFormOnThePage() throws Exception {
        PixiFormEndpoint ep = endpoint(CENTURY);
        Session a = new Session(ep.session(null));
        Session b = new Session(ep.session(a.cookie));
        Capture ha = new Capture(), hb = new Capture();
        assertEquals(200, ep.submit(ORIGIN, a.csrf, b.cookie, body("password", seal(a, a.challenge, "password", "A")), ha).status);
        assertEquals(200, ep.submit(ORIGIN, b.csrf, b.cookie, body("password", seal(b, b.challenge, "password", "B")), hb).status);
        assertEquals("A", ha.secrets.get("password"));
        assertEquals("B", hb.secrets.get("password"));
    }

    @Test
    void keepsOnlyTheNewestChallenges() throws Exception {
        PixiFormEndpoint ep = endpoint(CENTURY);
        String cookie = null;
        for (int i = 0; i < PixiFormEndpoint.MAX_CHALLENGES + 3; i++) cookie = ep.session(cookie).challengeCookie;
        assertEquals(PixiFormEndpoint.MAX_CHALLENGES, cookie.split("\\.").length);
    }

    @Test
    void refusesBadRequests() throws Exception {
        PixiFormEndpoint ep = endpoint(CENTURY);
        Session s = new Session(ep.session(null));
        String env = seal(s, s.challenge, "password", "x");
        Capture h = new Capture();
        assertEquals(403, ep.submit("https://evil.example", s.csrf, s.cookie, body("password", env), h).status, "other origin");
        assertEquals(403, ep.submit(null, s.csrf, s.cookie, body("password", env), h).status, "no origin");
        assertEquals(403, ep.submit(ORIGIN, null, s.cookie, body("password", env), h).status, "no CSRF token");
        assertEquals(403, ep.submit(ORIGIN, s.challenge, s.cookie, body("password", env), h).status, "a challenge is not a CSRF token");
        assertEquals(400, ep.submit(ORIGIN, s.csrf, s.cookie, body("other", env), h).status, "the field name is bound");
        assertEquals(400, ep.submit(ORIGIN, s.csrf, null, body("password", env), h).status, "no challenge cookie");
        String forged = s.cookie.substring(0, 50) + (s.cookie.endsWith("AAAA") ? "BBBB" : "AAAA");
        assertEquals(400, ep.submit(ORIGIN, s.csrf, forged, body("password", env), h).status, "forged challenge cookie");
        assertEquals(400, ep.submit(ORIGIN, s.csrf, s.cookie, null, h).status, "unreadable body");
        assertEquals(null, h.values, "the handler never ran");
        PixiFormEndpoint.Reply r = ep.submit(ORIGIN, s.csrf, s.cookie, body("password", env), h);
        assertEquals(200, r.status, "the original request still works");
    }

    @Test
    void passesHandlerErrorsThrough() throws Exception {
        PixiFormEndpoint ep = endpoint(CENTURY);
        Session s = new Session(ep.session(null));
        PixiFormEndpoint.Reply r = ep.submit(ORIGIN, s.csrf, s.cookie, body("email", "nope"),
            (v, sec) -> PixiFormEndpoint.Result.fail("Please fix the highlighted fields.", Map.of("email", "Enter a valid email address.")));
        assertEquals(422, r.status);
        assertEquals(false, r.body.get("ok"));
        assertEquals(Map.of("email", "Enter a valid email address."), r.body.get("fieldErrors"));
        assertEquals(500, ep.submit(ORIGIN, s.csrf, r.challengeCookie, body(), (v, sec) -> { throw new IllegalStateException("db down"); }).status);
    }

    @Test
    void wipesSecretsAfterTheHandler() throws Exception {
        PixiFormEndpoint ep = endpoint(CENTURY);
        Session s = new Session(ep.session(null));
        byte[][] kept = new byte[1][];
        ep.submit(ORIGIN, s.csrf, s.cookie, body("password", seal(s, s.challenge, "password", "secret")), (v, sec) -> {
            kept[0] = sec.get("password");
            return PixiFormEndpoint.Result.ok(null);
        });
        assertTrue(kept[0].length > 0);
        for (byte b : kept[0]) assertEquals(0, b);
    }

    @Test
    void refusesExpiredTokens() throws Exception {
        PixiFormEndpoint ep = endpoint(1);
        Session s = new Session(ep.session(null));
        Thread.sleep(5);
        assertEquals(403, ep.submit(ORIGIN, s.csrf, s.cookie, body("a", "b"), new Capture()).status);
    }

    @Test
    void tokensAreBoundToPurposeSecretAndTime() {
        Tokens t = new Tokens(SECRET, 1000);
        String c = t.issue(Tokens.CHALLENGE, 0);
        assertTrue(t.verify(Tokens.CHALLENGE, c, 999));
        assertFalse(t.verify(Tokens.CHALLENGE, c, 1000), "expired");
        assertFalse(t.verify(Tokens.CSRF, c, 0), "other purpose");
        assertFalse(new Tokens("another-secret-0123456789abcdef01234".getBytes(StandardCharsets.UTF_8), 1000).verify(Tokens.CHALLENGE, c, 0), "other secret");
        byte[] raw = Base64.getUrlDecoder().decode(c);
        ByteBuffer.wrap(raw).putLong(0, Long.MAX_VALUE); // extend the expiry without re-signing
        assertFalse(t.verify(Tokens.CHALLENGE, Base64.getUrlEncoder().withoutPadding().encodeToString(raw), 0), "tampered");
        assertFalse(t.verify(Tokens.CHALLENGE, null, 0));
        assertFalse(t.verify(Tokens.CHALLENGE, "short", 0));
        assertNotEquals(t.issue(Tokens.CHALLENGE, 0), t.issue(Tokens.CHALLENGE, 0), "random part");
        assertThrows(IllegalArgumentException.class, () -> new Tokens("too short".getBytes(StandardCharsets.UTF_8), 1000));
    }

    @Test
    void needsAnAllowedOrigin() {
        assertThrows(IllegalArgumentException.class, () -> new PixiFormEndpoint(TEST_KEY, new Tokens(SECRET, 1000), Set.of()));
    }

    /** Encrypts like the library's sealBytes: ECDH P-256, HKDF-SHA256, AES-256-GCM with the challenge and field in the AAD. */
    static String seal(Session s, String challenge, String field, String text) throws Exception {
        Base64.Encoder b64 = Base64.getUrlEncoder().withoutPadding();
        PublicKey server = KeyFactory.getInstance("EC").generatePublic(new X509EncodedKeySpec(Base64.getUrlDecoder().decode(s.spki)));
        KeyPairGenerator g = KeyPairGenerator.getInstance("EC");
        g.initialize(new ECGenParameterSpec("secp256r1"));
        KeyPair eph = g.generateKeyPair();
        ECPublicKey ep = (ECPublicKey) eph.getPublic();
        byte[] epk = new byte[65];
        epk[0] = 4;
        copy32(ep.getW().getAffineX().toByteArray(), epk, 1);
        copy32(ep.getW().getAffineY().toByteArray(), epk, 33);
        KeyAgreement ka = KeyAgreement.getInstance("ECDH");
        ka.init(eph.getPrivate());
        ka.doPhase(server, true);
        byte[] key = Pfe.hkdfSha256(ka.generateSecret(), epk, Pfe.INFO, 32);
        byte[] iv = new byte[12];
        new SecureRandom().nextBytes(iv);
        String header = "pfe1." + s.kid + "." + b64.encodeToString(epk) + "." + b64.encodeToString(iv);
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(key, "AES"), new GCMParameterSpec(128, iv));
        c.updateAAD((header + "|" + challenge + "|" + field).getBytes(StandardCharsets.UTF_8));
        return header + "." + b64.encodeToString(c.doFinal(text.getBytes(StandardCharsets.UTF_8)));
    }

    /** Writes a big-endian integer as exactly 32 bytes. */
    static void copy32(byte[] n, byte[] out, int off) {
        byte[] src = n.length > 32 ? Arrays.copyOfRange(n, n.length - 32, n.length) : n;
        System.arraycopy(src, 0, out, off + 32 - src.length, src.length);
    }
}
