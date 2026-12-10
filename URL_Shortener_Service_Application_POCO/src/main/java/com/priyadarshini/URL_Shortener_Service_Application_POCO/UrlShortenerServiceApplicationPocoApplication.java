package com.priyadarshini.URL_Shortener_Service_Application_POCO;

import com.mongodb.ConnectionString;
import com.mongodb.MongoClientSettings;
import com.mongodb.client.MongoClient;
import com.mongodb.client.MongoClients;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;
import org.springframework.data.jpa.repository.config.EnableJpaRepositories;
import org.springframework.data.mongodb.MongoDatabaseFactory;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.SimpleMongoClientDatabaseFactory;
import org.springframework.data.mongodb.repository.config.EnableMongoRepositories;
import org.springframework.scheduling.annotation.EnableAsync;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;

import java.util.concurrent.Executor;

@SpringBootApplication
@EnableAsync
@EnableScheduling
@EnableJpaRepositories(basePackages = {"com.priyadarshini.URL_Shortener_Service_Application_POCO.shortener.repository", "com.priyadarshini.URL_Shortener_Service_Application_POCO.user.repository", "com.priyadarshini.URL_Shortener_Service_Application_POCO.qr_generator.repository"})// Adjust to your JPA repo package
@EnableMongoRepositories(basePackages = "com.priyadarshini.URL_Shortener_Service_Application_POCO.analytics.repository") // Explicitly registers ClickEventRepo
public class UrlShortenerServiceApplicationPocoApplication {

	public static void main(String[] args) {
		SpringApplication.run(UrlShortenerServiceApplicationPocoApplication.class, args);
	}

	@Bean
	public MongoClient mongoClient() {
		ConnectionString connectionString = new ConnectionString("mongodb://localhost:27018/url_analytics");
		MongoClientSettings mongoClientSettings = MongoClientSettings.builder()
				.applyConnectionString(connectionString)
				.build();
		return MongoClients.create(mongoClientSettings);
	}

	@Bean
	public MongoDatabaseFactory mongoDatabaseFactory(MongoClient mongoClient) {
		return new SimpleMongoClientDatabaseFactory(mongoClient, "url_analytics");
	}

	@Bean
	public MongoTemplate mongoTemplate(MongoDatabaseFactory mongoDatabaseFactory) {
		return new MongoTemplate(mongoDatabaseFactory);
	}
}
