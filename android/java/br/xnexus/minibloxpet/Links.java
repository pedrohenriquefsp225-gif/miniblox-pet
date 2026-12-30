package br.xnexus.minibloxpet;

/** Endereços usados pelo app. Só estes abrem fora dele. */
final class Links {
    static final String UPDATE = "https://raw.githubusercontent.com/pedrohenriquefsp225-gif/miniblox-pet/main/atualizacao.json";
    /** Repassa os cuidados entre o PC e o celular, já criptografados. */
    static final String RELAY = "https://ntfy.sh/";
    static final String SITE = "https://pedrohenriquefsp225-gif.github.io/miniblox-pet/";
    static final String COMMUNITY = "https://www.roblox.com/communities/485429556";

    static final String DISCORD = "https://discord.gg/Tr5cthRUxb";

    static String map(String name) {
        if ("sexto".equals(name)) return "99490476764742";
        if ("onyx".equals(name)) return "94464213232984";
        if ("baile".equals(name)) return "106327655914625";
        if ("resgate".equals(name)) return "120213998739450";
        return null;
    }
    private Links() {}
}
