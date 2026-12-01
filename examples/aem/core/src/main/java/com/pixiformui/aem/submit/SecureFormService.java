package com.pixiformui.aem.submit;

import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Map;
import org.osgi.service.component.annotations.Activate;
import org.osgi.service.component.annotations.Component;
import org.osgi.service.component.annotations.Modified;
import org.osgi.service.metatype.annotations.AttributeDefinition;
import org.osgi.service.metatype.annotations.AttributeType;
import org.osgi.service.metatype.annotations.Designate;
import org.osgi.service.metatype.annotations.ObjectClassDefinition;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Holds the Secure Form keys and settings, from OSGi configuration. On AEM as a Cloud Service, set the key and the
 * secret as Cloud Manager secret environment variables and reference them with {@code $[secret:NAME]}.
 */
@Component(service = SecureFormService.class)
@Designate(ocd = SecureFormService.Config.class)
public class SecureFormService {
    private static final Logger LOG = LoggerFactory.getLogger(SecureFormService.class);

    @ObjectClassDefinition(name = "PixiFormUI Secure Form", description = "Keys and settings for /bin/pixiformui/session and /submit.")
    public @interface Config {
        @AttributeDefinition(name = "PFE1 private key", description = "P-256 PKCS#8 PEM. Use a secret, never the repository.", type = AttributeType.PASSWORD)
        String privateKeyPem();

        @AttributeDefinition(name = "Token secret", description = "At least 32 characters; the same on every publish instance.", type = AttributeType.PASSWORD)
        String tokenSecret();

        @AttributeDefinition(name = "Allowed origins", description = "Sites allowed to post, such as https://www.example.com")
        String[] allowedOrigins() default {};

        @AttributeDefinition(name = "Token lifetime (minutes)", description = "How long a session's challenge and CSRF token stay valid.")
        int tokenMinutes() default 60;
    }

    private volatile PixiFormEndpoint endpoint;
    private volatile long tokenSeconds;

    @Activate
    @Modified
    protected void activate(Config config) {
        endpoint = null;
        tokenSeconds = Math.max(1, config.tokenMinutes()) * 60L;
        try {
            Tokens tokens = new Tokens(config.tokenSecret().getBytes(StandardCharsets.UTF_8), tokenSeconds * 1000);
            endpoint = new PixiFormEndpoint(config.privateKeyPem(), tokens, new HashSet<>(Arrays.asList(config.allowedOrigins())));
        } catch (Exception e) {
            // Never log the key or the secret themselves.
            LOG.error("Secure Form is not configured: {}", e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage());
        }
    }

    /** The endpoint, or null while the configuration is missing or invalid (the servlets answer 503). */
    public PixiFormEndpoint endpoint() { return endpoint; }

    /** Max-Age for the challenge cookie. */
    public long tokenSeconds() { return tokenSeconds; }

    /**
     * Your form handling. This example checks one rule and stores nothing: replace it with yours (save to a
     * database, call a back-end API, send an email). Repeat every browser check here; never log the values.
     */
    public PixiFormEndpoint.Result handle(Map<String, Object> values, Map<String, byte[]> secrets) {
        Object email = values.get("email");
        if (email != null && !String.valueOf(email).matches("[^@\\s]+@[^@\\s]+\\.[^@\\s]+")) {
            return PixiFormEndpoint.Result.fail("Please fix the highlighted fields.", Map.of("email", "Enter a valid email address."));
        }
        LOG.info("Secure Form received fields {} ({} encrypted)", values.keySet(), secrets.size());
        return PixiFormEndpoint.Result.ok("Thanks, we received your details.");
    }
}
