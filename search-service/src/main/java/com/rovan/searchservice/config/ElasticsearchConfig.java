package com.rovan.searchservice.config;

import co.elastic.clients.elasticsearch.ElasticsearchClient;
import co.elastic.clients.json.jackson.JacksonJsonpMapper;
import co.elastic.clients.transport.rest_client.RestClientTransport;
import org.apache.http.HttpHost;
import org.elasticsearch.client.RestClient;
import org.elasticsearch.client.RestClientBuilder;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class ElasticsearchConfig {

    private final SearchProperties properties;

    public ElasticsearchConfig(SearchProperties properties) {
        this.properties = properties;
    }

    @Bean(destroyMethod = "close")
    public RestClient elasticsearchRestClient() {
        String url = properties.elasticsearchUrl();
        RestClientBuilder builder = RestClient.builder(HttpHost.create(url));

        String apiKey = properties.elasticsearchApiKey();
        if (apiKey != null && !apiKey.isBlank()) {
            // API key format: base64(id:api_key) sent as Authorization: ApiKey <key>
            builder.setDefaultHeaders(
                    new org.apache.http.Header[]{
                            new org.apache.http.message.BasicHeader(
                                    "Authorization", "ApiKey " + apiKey)});
        }

        builder.setRequestConfigCallback(rc ->
                rc.setConnectTimeout((int) properties.connectTimeoutMs())
                        .setSocketTimeout((int) properties.readTimeoutMs()));
        return builder.build();
    }

    @Bean
    public ElasticsearchClient elasticsearchClient(RestClient restClient) {
        RestClientTransport transport = new RestClientTransport(
                restClient, new JacksonJsonpMapper());
        return new ElasticsearchClient(transport);
    }
}
