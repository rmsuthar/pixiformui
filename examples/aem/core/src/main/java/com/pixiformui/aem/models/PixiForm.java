package com.pixiformui.aem.models;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.net.URI;
import java.util.regex.Pattern;
import javax.annotation.PostConstruct;
import org.apache.sling.api.resource.Resource;
import org.apache.sling.models.annotations.DefaultInjectionStrategy;
import org.apache.sling.models.annotations.Model;
import org.apache.sling.models.annotations.injectorspecific.ValueMapValue;

/**
 * Builds the PixiFormUI config for the Secure Form component from its dialog. Only JSON reaches the page; the
 * clientlib (ui.frontend/.../pixiform.ts) mounts it.
 *
 * <p>Two sources: a PixiForm Cloud form id (the clientlib loads the design saved in Cloud, and the dialog's texts
 * override it), or fields JSON pasted in the dialog (posted to this site's servlet or the Submit URL).
 */
@Model(adaptables = Resource.class, defaultInjectionStrategy = DefaultInjectionStrategy.OPTIONAL)
public class PixiForm {
    static final String SERVLET = "/bin/pixiformui";
    static final String DEFAULT_CLOUD = "https://cloud.pixiformui.lets.gen.in";
    static final Pattern FORM_ID = Pattern.compile("[A-Za-z0-9_-]{6,40}");
    private static final ObjectMapper JSON = new ObjectMapper();

    @ValueMapValue private String cloudFormId;
    @ValueMapValue private String cloudUrl;
    @ValueMapValue private String title;
    @ValueMapValue private String subtitle;
    @ValueMapValue private String submitText;
    @ValueMapValue private String fieldsJson;
    @ValueMapValue private String action;
    @ValueMapValue private String session;
    @ValueMapValue private String theme;

    private String configJson;
    private String cloudConfigUrl;
    private String error;

    @PostConstruct
    protected void init() {
        ObjectNode cfg = JSON.createObjectNode();
        put(cfg, "title", title);
        put(cfg, "subtitle", subtitle);
        put(cfg, "submitText", submitText);
        put(cfg, "theme", theme);

        if (!isBlank(cloudFormId)) {
            String id = cloudFormId.trim();
            String base = isBlank(cloudUrl) ? DEFAULT_CLOUD : cloudUrl.trim().replaceAll("/+$", "");
            if (!FORM_ID.matcher(id).matches()) { error = "Secure Form: the Cloud form id should look like R2VzqbO11qIR."; return; }
            if (!isHttpsOrigin(base)) { error = "Secure Form: the Cloud address must be an https:// address with no path."; return; }
            cloudConfigUrl = base + "/f/" + id + "/config";
            configJson = write(cfg); // only the dialog's overrides; the fields come from Cloud
            return;
        }

        if (isBlank(fieldsJson)) return;
        try {
            JsonNode parsed = JSON.readTree(fieldsJson);
            // Accept a bare fields array, or a config copied from the playground (only fields or steps are used).
            if (parsed.isArray()) cfg.set("fields", parsed);
            else if (parsed.isObject() && parsed.has("steps") && parsed.get("steps").isArray()) cfg.set("steps", parsed.get("steps"));
            else if (parsed.isObject() && parsed.has("fields") && parsed.get("fields").isArray()) cfg.set("fields", parsed.get("fields"));
            else { error = "Secure Form: the JSON needs a fields array, or an object with fields or steps."; return; }
            configJson = write(cfg);
        } catch (Exception e) {
            error = "Secure Form: the fields JSON is not valid (" + e.getClass().getSimpleName() + ").";
        }
    }

    /** The config (or, for a Cloud form, the overrides) as JSON; null when there is nothing to show. */
    public String getConfigJson() { return configJson; }

    /** The Cloud URL the clientlib loads the saved design from, or null. */
    public String getCloudConfigUrl() { return cloudConfigUrl; }

    /** Why the config couldn't be built (shown to authors in edit mode only). */
    public String getError() { return error; }

    /** The submit URL; this site's servlet when the dialog leaves it empty. Not used for a Cloud form. */
    public String getAction() {
        if (cloudConfigUrl != null) return null;
        return isBlank(action) ? SERVLET + "/submit" : action.trim();
    }

    /** The session URL; this site's servlet when both URLs are left empty. Not used for a Cloud form. */
    public String getSession() {
        if (cloudConfigUrl != null) return null;
        if (!isBlank(session)) return session.trim();
        return isBlank(action) ? SERVLET + "/session" : null;
    }

    static boolean isHttpsOrigin(String s) {
        try {
            URI u = new URI(s);
            return "https".equals(u.getScheme()) && u.getHost() != null && (u.getPath() == null || u.getPath().isEmpty()) && u.getQuery() == null && u.getFragment() == null && u.getUserInfo() == null;
        } catch (Exception e) {
            return false;
        }
    }

    private static String write(ObjectNode cfg) {
        try { return JSON.writeValueAsString(cfg); } catch (Exception e) { return "{}"; }
    }

    private static void put(ObjectNode cfg, String key, String value) {
        if (!isBlank(value)) cfg.put(key, value.trim());
    }

    private static boolean isBlank(String s) { return s == null || s.trim().isEmpty(); }
}
