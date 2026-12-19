package com.dzone.app.service;

import com.dzone.app.config.AppProperties;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.io.File;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.TimeUnit;

/**
 * Process bridge connecting Spring Boot CatalogMlService to the standalone
 * Python 3 ML & URL Extraction engine inside python_ml/dzone_ml_engine.py.
 */
@Service
public class PythonMlBridge {

    private final AppProperties properties;
    private final ObjectMapper mapper = new ObjectMapper();
    private volatile String resolvedPythonExec;
    private volatile boolean probed = false;

    public PythonMlBridge(AppProperties properties) {
        this.properties = properties;
    }

    public synchronized boolean isAvailable() {
        if (!properties.getPythonMl().isEnabled()) return false;
        if (resolveScriptFile() == null) return false;
        if (!probed) {
            resolvedPythonExec = detectPythonExecutable();
            probed = true;
        }
        return resolvedPythonExec != null;
    }

    public String getScriptPath() {
        File f = resolveScriptFile();
        return f == null ? "" : f.getAbsolutePath();
    }

    public Optional<Map<String, Object>> invoke(String action, Map<String, Object> payload) {
        if (!isAvailable()) return Optional.empty();
        File scriptFile = resolveScriptFile();
        if (scriptFile == null) return Optional.empty();

        Map<String, Object> req = new LinkedHashMap<>();
        if (payload != null) req.putAll(payload);
        req.put("action", action);

        try {
            ProcessBuilder pb = new ProcessBuilder(resolvedPythonExec, scriptFile.getAbsolutePath());
            pb.directory(scriptFile.getParentFile());
            pb.environment().put("PYTHONIOENCODING", "utf-8");
            pb.environment().put("PYTHONUTF8", "1");
            pb.redirectError(ProcessBuilder.Redirect.DISCARD);
            Process proc = pb.start();

            try (OutputStream os = proc.getOutputStream()) {
                os.write(mapper.writeValueAsString(req).getBytes(StandardCharsets.UTF_8));
                os.flush();
            }

            // Drain stdout concurrently on a virtual/daemon reader so Windows 4 KB pipe buffers never deadlock waitFor()
            final java.io.ByteArrayOutputStream stdoutBuf = new java.io.ByteArrayOutputStream();
            Thread reader = new Thread(() -> {
                try (java.io.InputStream is = proc.getInputStream()) {
                    is.transferTo(stdoutBuf);
                } catch (Exception ignored) {}
            }, "pyml-stdout-reader");
            reader.setDaemon(true);
            reader.start();

            int timeout = Math.max(5, properties.getPythonMl().getTimeoutSeconds());
            boolean finished = proc.waitFor(timeout, TimeUnit.SECONDS);
            if (!finished) {
                proc.destroyForcibly();
                return Optional.empty();
            }
            reader.join(2000);

            String stdout = stdoutBuf.toString(StandardCharsets.UTF_8).trim();
            if (stdout.isEmpty()) return Optional.empty();

            Map<String, Object> parsed = mapper.readValue(stdout, new TypeReference<>() {});
            Object sc = parsed.get("statusCode");
            if (sc instanceof Number n && n.intValue() == 400) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        String.valueOf(parsed.getOrDefault("error", "Invalid URL or request."))
                );
            }
            if (proc.exitValue() != 0 && parsed.containsKey("error")) {
                return Optional.empty();
            }
            return Optional.of(parsed);
        } catch (ResponseStatusException rse) {
            throw rse;
        } catch (Exception ignored) {
            return Optional.empty();
        }
    }

    private File resolveScriptFile() {
        List<String> candidates = new ArrayList<>();
        String cfg = properties.getPythonMl().getScriptPath();
        if (cfg != null && !cfg.isBlank()) candidates.add(cfg.trim());
        candidates.add("../python_ml/dzone_ml_engine.py");
        candidates.add("python_ml/dzone_ml_engine.py");
        candidates.add("/app/python_ml/dzone_ml_engine.py");

        for (String path : candidates) {
            File f = new File(path);
            if (f.exists() && f.isFile()) return f;
        }
        return null;
    }

    private String detectPythonExecutable() {
        List<String> candidates = new ArrayList<>();
        String cfg = properties.getPythonMl().getExecutable();
        if (cfg != null && !cfg.isBlank()) candidates.add(cfg.trim());
        candidates.add("python");
        candidates.add("python3");

        for (String exe : candidates) {
            try {
                Process p = new ProcessBuilder(exe, "--version").start();
                if (p.waitFor(3, TimeUnit.SECONDS) && p.exitValue() == 0) {
                    return exe;
                }
            } catch (Exception ignored) {}
        }
        return null;
    }
}
