package studio.uml;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;

/** Extra model tools supplied by the agent runtime (skill loading and delegation). */
interface ExtraTools {
    ArrayNode declarations();
    boolean handles(String name);
    ObjectNode execute(String name, JsonNode args);
}
