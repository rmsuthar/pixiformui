package com.pixiformui.aem.servlets;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pixiformui.aem.submit.PixiFormEndpoint;
import com.pixiformui.aem.submit.SecureFormService;
import java.io.IOException;
import java.io.InputStream;
import java.util.Map;
import javax.servlet.Servlet;
import javax.servlet.http.Cookie;
import org.apache.sling.api.SlingHttpServletRequest;
import org.apache.sling.api.SlingHttpServletResponse;
import org.apache.sling.api.servlets.SlingAllMethodsServlet;
import org.apache.sling.api.servlets.SlingSafeMethodsServlet;
import org.apache.sling.servlets.annotations.SlingServletPaths;
import org.osgi.service.component.annotations.Component;
import org.osgi.service.component.annotations.Reference;

/** The Secure Form endpoints: GET /bin/pixiformui/session and POST /bin/pixiformui/submit. */
public final class SecureFormServlets {
    static final String COOKIE = "pixiformui_ch";
    static final String PATH = "/bin/pixiformui";
    static final int MAX_BODY = 64 * 1024;
    static final ObjectMapper JSON = new ObjectMapper();

    private SecureFormServlets() {}

    @Component(service = Servlet.class)
    @SlingServletPaths(PATH + "/session")
    public static class Session extends SlingSafeMethodsServlet {
        @Reference private transient SecureFormService service;

        @Override
        protected void doGet(SlingHttpServletRequest req, SlingHttpServletResponse res) throws IOException {
            PixiFormEndpoint endpoint = service.endpoint();
            if (endpoint == null) { unavailable(res); return; }
            write(res, endpoint.session(cookie(req)), service.tokenSeconds());
        }
    }

    @Component(service = Servlet.class)
    @SlingServletPaths(PATH + "/submit")
    public static class Submit extends SlingAllMethodsServlet {
        @Reference private transient SecureFormService service;

        @Override
        protected void doPost(SlingHttpServletRequest req, SlingHttpServletResponse res) throws IOException {
            PixiFormEndpoint endpoint = service.endpoint();
            if (endpoint == null) { unavailable(res); return; }
            String type = req.getContentType();
            Map<String, Object> body = type != null && type.startsWith("application/json") ? readJson(req) : null;
            write(res, endpoint.submit(req.getHeader("Origin"), req.getHeader("X-CSRF-Token"), cookie(req), body, service::handle), service.tokenSeconds());
        }
    }

    static String cookie(SlingHttpServletRequest req) {
        Cookie c = req.getCookie(COOKIE);
        return c == null ? null : c.getValue();
    }

    /** Parses at most MAX_BODY bytes of a JSON object; null if it is larger or not an object. */
    static Map<String, Object> readJson(SlingHttpServletRequest req) throws IOException {
        if (req.getContentLengthLong() > MAX_BODY) return null;
        try (InputStream in = req.getInputStream()) {
            byte[] bytes = in.readNBytes(MAX_BODY + 1);
            if (bytes.length > MAX_BODY) return null;
            return JSON.readValue(bytes, new TypeReference<Map<String, Object>>() {});
        } catch (com.fasterxml.jackson.core.JsonProcessingException e) {
            return null;
        }
    }

    static void write(SlingHttpServletResponse res, PixiFormEndpoint.Reply reply, long maxAge) throws IOException {
        res.setStatus(reply.status);
        res.setContentType("application/json");
        res.setCharacterEncoding("UTF-8");
        res.setHeader("Cache-Control", "no-store");
        // HttpOnly so page scripts can't read it; SameSite=Strict so other sites' requests don't carry it.
        res.addHeader("Set-Cookie", COOKIE + "=" + reply.challengeCookie + "; Path=" + PATH + "; Max-Age=" + maxAge + "; HttpOnly; Secure; SameSite=Strict");
        JSON.writeValue(res.getWriter(), reply.body);
    }

    static void unavailable(SlingHttpServletResponse res) throws IOException {
        res.setStatus(503);
        res.setContentType("application/json");
        res.setHeader("Cache-Control", "no-store");
        res.getWriter().write("{\"ok\":false,\"message\":\"This form isn't available right now.\"}");
    }
}
