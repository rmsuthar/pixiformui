package com.pixiformui.aem.submit;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

/**
 * Stateless, signed tokens for AEM publish, where requests can land on any publish instance and there is no shared
 * session store. Used for PFE1 challenges and CSRF tokens (each with its own purpose, so one can't stand in for the
 * other).
 *
 * <p>A token is base64url(expiry[8] | random[16] | HMAC-SHA256(secret, purpose | expiry | random)[16]): 54
 * characters, which fits the library's 16 to 128 character challenge limit. Any instance with the same secret can
 * check it.
 *
 * <p>Unlike a stored session challenge, a signed one can be reused until it expires. Encrypted values stay bound to
 * their challenge and field name, so a captured request can only be replayed unchanged, and only within the time
 * limit. If that matters for a form, make its handling idempotent or record used challenges in a shared store.
 */
public final class Tokens {
    public static final String CHALLENGE = "pfe1-challenge";
    public static final String CSRF = "csrf";

    private static final int RANDOM = 16, MAC = 16, LENGTH = 8 + RANDOM + MAC, ENCODED = 54;
    private static final SecureRandom RNG = new SecureRandom();

    private final byte[] secret;
    private final long ttlMillis;

    public Tokens(byte[] secret, long ttlMillis) {
        if (secret == null || secret.length < 32) throw new IllegalArgumentException("Use a secret of at least 32 bytes.");
        if (ttlMillis <= 0) throw new IllegalArgumentException("ttlMillis must be positive.");
        this.secret = secret.clone();
        this.ttlMillis = ttlMillis;
    }

    /** A new token for this purpose that expires after the configured time. */
    public String issue(String purpose) { return issue(purpose, System.currentTimeMillis()); }

    String issue(String purpose, long now) {
        ByteBuffer b = ByteBuffer.allocate(LENGTH);
        b.putLong(now + ttlMillis);
        byte[] random = new byte[RANDOM];
        RNG.nextBytes(random);
        b.put(random);
        b.put(mac(purpose, b.array()), 0, MAC);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(b.array());
    }

    /** True when the token was issued for this purpose with this secret and hasn't expired. */
    public boolean verify(String purpose, String token) { return verify(purpose, token, System.currentTimeMillis()); }

    boolean verify(String purpose, String token, long now) {
        if (token == null || token.length() != ENCODED) return false;
        byte[] raw;
        try { raw = Base64.getUrlDecoder().decode(token); } catch (IllegalArgumentException e) { return false; }
        if (raw.length != LENGTH) return false;
        byte[] want = new byte[MAC], got = new byte[MAC];
        System.arraycopy(mac(purpose, raw), 0, want, 0, MAC);
        System.arraycopy(raw, 8 + RANDOM, got, 0, MAC);
        return MessageDigest.isEqual(want, got) && ByteBuffer.wrap(raw, 0, 8).getLong() > now;
    }

    /** HMAC over purpose and the first 24 bytes (expiry and random) of a token. */
    private byte[] mac(String purpose, byte[] token) {
        try {
            Mac m = Mac.getInstance("HmacSHA256");
            m.init(new SecretKeySpec(secret, "HmacSHA256"));
            m.update(purpose.getBytes(StandardCharsets.US_ASCII));
            m.update((byte) 0);
            m.update(token, 0, 8 + RANDOM);
            return m.doFinal();
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }
}
