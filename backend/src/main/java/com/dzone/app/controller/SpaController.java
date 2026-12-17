package com.dzone.app.controller;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

/**
 * Forwards non-API single-page-application routes to the bundled React entrypoint (`index.html`).
 */
@Controller
public class SpaController {

    @GetMapping({
            "/{path:^(?!api$|h2-console$|assets$|catalog$)[^\\.]*}",
            "/{first:^(?!api$|h2-console$|assets$|catalog$)[^\\.]*}/{second:[^\\.]*}"
    })
    public String forwardSpa() {
        return "forward:/index.html";
    }
}
