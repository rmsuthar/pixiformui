package com.pixiformui.aem.models;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import javax.annotation.PostConstruct;
import org.apache.sling.api.resource.Resource;
import org.apache.sling.models.annotations.DefaultInjectionStrategy;
import org.apache.sling.models.annotations.Model;
import org.apache.sling.models.annotations.injectorspecific.ValueMapValue;

/**
 * Builds the PixiFormUI config for the Secure Form component from its dialog. Only JSON reaches the page; the
 * clientlib (ui.frontend/.../pixiform.ts) mounts it.
 */
@Model(adaptables = Resource.class, defaultInjectionStrategy = DefaultInjectionStrategy.OPTIONAL)
public class PixiForm {
    static final String SERVLET = "/bin/pixiformui/pixiform";
    private static final ObjectMapper JSON = new ObjectMapper();

    @ValueMapValue private String title;
    @ValueMapValue private String subtitle;
    @ValueMapValue private String submitText;
    @ValueMapValue private String fieldsJson;
    @ValueMapValue private String action;
    @ValueMapValue private String session;
    @ValueMapValue private String theme;

    private String configJson;
    private String error;

    @PostConstruct
    protected void init() {
        if (isBlank(fieldsJson)) return;
        try {
            JsonNode parsed = JSON.readTree(fieldsJson);
            ObjectNode cfg = JSON.createObjectNode();
            // Accept a bare fields array, or a config copied from the playground (only fields or steps are used).
            if (parsed.isArray()) cfg.set("fields", parsed);
            else if (parsed.isObject() && parsed.has("steps") && parsed.get("steps").isArray()) cfg.set("steps", parsed.get("steps"));
            else if (parsed.isObject() && parsed.has("fields") && parsed.get("fields").isArray()) cfg.set("fields", parsed.get("fields"));
            else { error = "Secure Form: the JSON needs a fields array, or an object with fields or steps."; return; }
            put(cfg, "title", title);
            put(cfg, "subtitle", subtitle);
            put(cfg, "submitText", submitText);
            put(cfg, "theme", theme);
            configJson = JSON.writeValueAsString(cfg);
        } catch (Exception e) {
            error = "Secure Form: the fields JSON is not valid (" + e.getClass().getSimpleName() + ").";
        }
    }

    /** The config as JSON, or null when the dialog is empty or invalid. HTL escapes it for the attribute. */
    public String getConfigJson() { return configJson; }

    /** Why the config couldn't be built (shown to authors in edit mode only). */
    public String getError() { return error; }

    /** The submit URL; this site's servlet when the dialog leaves it empty. */
    public String getAction() { return isBlank(action) ? SERVLET + "/submit" : action.trim(); }

    /** The session URL; this site's servlet when both URLs are left empty. */
    public String getSession() {
        if (!isBlank(session)) return session.trim();
        return isBlank(action) ? SERVLET + "/session" : null;
    }

    private static void put(ObjectNode cfg, String key, String value) {
        if (!isBlank(value)) cfg.put(key, value.trim());
    }

    private static boolean isBlank(String s) { return s == null || s.trim().isEmpty(); }
}
